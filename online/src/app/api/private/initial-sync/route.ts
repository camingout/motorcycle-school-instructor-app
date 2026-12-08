import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import {
  schools, students, lessonTypes, courseTemplates, studentCourses, lessons, payments,
  mobileSyncMappings,
} from "@/lib/db/schema";
import { enqueueLessonCalendarSync } from "@/lib/google-calendar/lesson-sync-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const statuses = ["scheduled", "completed", "cancelled", "no_show", "needs_confirmation"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SchoolInput = { id: string; name: string; color?: string; active?: boolean };
type StudentInput = { id: string; name: string; phone?: string; telegram?: string };
type LessonTypeInput = { id: string; name: string; courseLength?: number; active?: boolean; archived?: boolean };
type LessonInput = {
  id: string; date: string; time: string; startsAt?: string; endsAt?: string; duration: number; student: string;
  school?: string; type: string; typeId?: string; price?: string; rent?: string; comment?: string; studentPhone?: string;
  status?: string; courseCycleId?: string; courseLessonNumber?: number; courseLengthSnapshot?: number;
  paymentReceived?: boolean; receivedAmount?: string;
};
type CoursePaymentInput = { paidLessons?: number; closed?: boolean };
type Payload = {
  schools: SchoolInput[];
  students: StudentInput[];
  lessonTypes: LessonTypeInput[];
  lessons: LessonInput[];
  coursePayments: Record<string, CoursePaymentInput>;
};

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
function text(value: unknown, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function normalizeName(value: string) {
  return value.trim().normalize("NFKC").replace(/\s+/g, " ").toLocaleLowerCase();
}
function resolveLocalStudent(studentsList: StudentInput[], lesson: LessonInput) {
  const candidates = studentsList.filter(item => normalizeName(item.name) === normalizeName(lesson.student));
  if (candidates.length <= 1) return candidates[0] ?? null;
  const phone = text(lesson.studentPhone, 40).replace(/[\s()-]/g, "");
  if (phone) {
    const matching = candidates.filter(item => text(item.phone, 40).replace(/[\s()-]/g, "") === phone);
    if (matching.length === 1) return matching[0];
  }
  throw new Error("Знайдено кількох учнів з однаковим ім’ям для заняття " + lesson.id + ". Потрібне однозначне зіставлення.");
}
function amount(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const normalized = String(value).trim().replace(/[^0-9,.-]/g, "").replace(",", ".");
  if (!normalized || !/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) && number >= 0 ? number.toFixed(2) : null;
}
function localDateTime(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const value = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (value.getFullYear() !== year || value.getMonth() !== month - 1 || value.getDate() !== day ||
      value.getHours() !== hour || value.getMinutes() !== minute) return null;
  return value;
}
function validArray(value: unknown): value is unknown[] { return Array.isArray(value); }

export async function POST(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (!isMobileBearer && !sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  if (!context.instructorId) return error("Active instructor profile required", 403);

  let raw: unknown;
  try { raw = await request.json(); } catch { return error("Invalid JSON body", 400); }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return error("Invalid sync payload", 400);
  const body = raw as Record<string, unknown>;
  const schoolsValue = body.schools;
  const studentsValue = body.students;
  const lessonTypesValue = body.lessonTypes;
  const lessonsValue = body.lessons;
  if (!validArray(schoolsValue) || !validArray(studentsValue) ||
      !validArray(lessonTypesValue) || !validArray(lessonsValue) ||
      !body.coursePayments || typeof body.coursePayments !== "object" || Array.isArray(body.coursePayments)) {
    return error("Missing sync collections", 400);
  }
  const counts = [schoolsValue.length, studentsValue.length, lessonTypesValue.length, lessonsValue.length];
  if (counts.some(count => count > 2000) || counts.reduce((a, b) => a + b, 0) > 5000) {
    return error("Sync payload is too large; split it into smaller batches", 413);
  }

  const schoolsInput = schoolsValue as SchoolInput[];
  const studentsInput = studentsValue as StudentInput[];
  const typesInput = lessonTypesValue as LessonTypeInput[];
  const lessonsInput = lessonsValue as LessonInput[];
  const paymentsInput = body.coursePayments as Record<string, CoursePaymentInput>;
  const uniqueIds = (items: { id: string }[]) => items.every(item =>
    item && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 200
  ) && new Set(items.map(item => item.id)).size === items.length;
  if (![schoolsInput, studentsInput, typesInput, lessonsInput].every(uniqueIds)) {
    return error("Every local record must have a unique, non-empty ID", 400);
  }
  if (studentsInput.some(item => !text(item.name, 160)) ||
      typesInput.some(item => !text(item.name, 160) ||
        (item.courseLength !== undefined && (!Number.isInteger(item.courseLength) || item.courseLength < 1 || item.courseLength > 100))) ||
      schoolsInput.some(item => !text(item.name, 160)) ||
      lessonsInput.some(item => !text(item.student, 160) || !text(item.type, 160) ||
        !Number.isInteger(item.duration) || item.duration < 1 || item.duration > 1440)) {
    return error("One or more local records contain invalid fields", 400);
  }

  const db = getDb();
  const orgId = context.organizationId;
  const instructorId = context.instructorId;
  const summary = {
    schoolsCreated: 0, studentsCreated: 0, lessonTypesCreated: 0,
    courseTemplatesCreated: 0, studentCoursesCreated: 0, lessonsCreated: 0,
    paymentsCreated: 0, alreadySynced: 0, calendarEventsQueued: 0,
  };

  try {
    await db.transaction(async (tx) => {
      const mapping = async (entityType: string, localId: string) => {
        const [found] = await tx.select({ remoteId: mobileSyncMappings.remoteId })
          .from(mobileSyncMappings).where(and(
            eq(mobileSyncMappings.organizationId, orgId),
            eq(mobileSyncMappings.instructorId, instructorId),
            eq(mobileSyncMappings.entityType, entityType),
            eq(mobileSyncMappings.localId, localId),
          )).limit(1);
        return found?.remoteId ?? null;
      };
      const saveMapping = async (entityType: string, localId: string, remoteId: string) => {
        await tx.insert(mobileSyncMappings).values({
          organizationId: orgId, instructorId, entityType, localId, remoteId,
        });
      };
      const schoolIds = new Map<string, string>();
      const studentIds = new Map<string, string>();
      const typeIds = new Map<string, string>();
      const courseIds = new Map<string, string>();
      const lessonIds = new Map<string, string>();

      for (const local of schoolsInput) {
        let remoteId = await mapping("school", local.id);
        if (remoteId) { schoolIds.set(local.id, remoteId); summary.alreadySynced++; continue; }
        const name = text(local.name, 160);
        const [existing] = await tx.select({ id: schools.id }).from(schools).where(and(
          eq(schools.organizationId, orgId), eq(schools.name, name),
        )).limit(1);
        if (existing) remoteId = existing.id;
        else {
          const [created] = await tx.insert(schools).values({
            organizationId: orgId, name, color: /^#[0-9a-f]{6}$/i.test(text(local.color, 7)) ? text(local.color, 7) : "#64748B",
            isActive: local.active !== false,
          }).returning({ id: schools.id });
          remoteId = created.id; summary.schoolsCreated++;
        }
        await saveMapping("school", local.id, remoteId);
        schoolIds.set(local.id, remoteId);
      }

      for (const local of studentsInput) {
        let remoteId = await mapping("student", local.id);
        if (remoteId) { studentIds.set(local.id, remoteId); summary.alreadySynced++; continue; }
        // Preserve the instructor's original phone text, including national formats.
        const phone = text(local.phone, 40) || null;
        const telegramRaw = text(local.telegram, 120);
        const telegramMatch = telegramRaw.match(/^(?:https?:\/\/)?t\.me\/([A-Za-z0-9_]{5,32})\/?$|^@?([A-Za-z0-9_]{5,32})$/i);
        const telegram = telegramRaw ? (telegramMatch ? `@${telegramMatch[1] ?? telegramMatch[2]}` : null) : null;
        const [created] = await tx.insert(students).values({
          organizationId: orgId, primaryInstructorId: instructorId,
          fullName: text(local.name, 160), phone, telegram,
        }).returning({ id: students.id });
        remoteId = created.id; summary.studentsCreated++;
        await saveMapping("student", local.id, remoteId);
        studentIds.set(local.id, remoteId);
      }

      for (const local of typesInput) {
        let remoteId = await mapping("lesson_type", local.id);
        if (remoteId) { typeIds.set(local.id, remoteId); summary.alreadySynced++; continue; }
        const name = text(local.name, 160);
        const [existing] = await tx.select({ id: lessonTypes.id }).from(lessonTypes).where(and(
          eq(lessonTypes.organizationId, orgId), eq(lessonTypes.name, name),
        )).limit(1);
        if (existing) remoteId = existing.id;
        else {
          const [created] = await tx.insert(lessonTypes).values({
            organizationId: orgId, name,
            courseLength: Number.isInteger(local.courseLength) && Number(local.courseLength) > 0 ? Number(local.courseLength) : null,
            isActive: local.active !== false && local.archived !== true,
          }).returning({ id: lessonTypes.id });
          remoteId = created.id; summary.lessonTypesCreated++;
        }
        await saveMapping("lesson_type", local.id, remoteId);
        typeIds.set(local.id, remoteId);
      }

      const cycleGroups = new Map<string, LessonInput[]>();
      for (const local of lessonsInput) {
        if (!local.courseCycleId) continue;
        const group = cycleGroups.get(local.courseCycleId) ?? [];
        group.push(local); cycleGroups.set(local.courseCycleId, group);
      }
      const templateIds = new Map<string, string>();
      for (const cycleId of Array.from(cycleGroups.keys())) {
        const group = cycleGroups.get(cycleId)!;
        const first = group[0];
        const resolvedStudents = group.map(item => resolveLocalStudent(studentsInput, item));
        if (resolvedStudents.some(item => !item) ||
            new Set(resolvedStudents.map(item => item!.id)).size !== 1) {
          throw new Error("Курс " + cycleId + " містить заняття різних учнів або учня не вдалося визначити однозначно.");
        }
        const groupTypeKeys = new Set(group.map(item => item.typeId || normalizeName(item.type)));
        if (groupTypeKeys.size !== 1) {
          throw new Error("Курс " + cycleId + " містить різні типи занять. Розділіть їх на окремі курси.");
        }
        const localTypeId = first.typeId || typesInput.find(type => type.name === first.type)?.id;
        const remoteTypeId = localTypeId ? typeIds.get(localTypeId) : undefined;
        const total = Math.max(1, ...group.map(item => Number(item.courseLengthSnapshot) || 0),
          ...(localTypeId ? [Number(typesInput.find(item => item.id === localTypeId)?.courseLength) || 0] : []));
        const explicitNumbers = group
          .map(item => item.courseLessonNumber)
          .filter((value): value is number => value !== undefined);
        if (explicitNumbers.some(value => !Number.isInteger(value) || value < 1 || value > total) ||
            new Set(explicitNumbers).size !== explicitNumbers.length) {
          throw new Error("Курс " + cycleId + " містить некоректні або повторювані номери занять.");
        }
        const templateLocalId = `${localTypeId || first.type}:${total}`;
        let templateId = templateIds.get(templateLocalId) || await mapping("course_template", templateLocalId);
        if (!templateId) {
          const [created] = await tx.insert(courseTemplates).values({
            organizationId: orgId, lessonTypeId: remoteTypeId ?? null,
            name: `${text(first.type, 160)} · ${total}`,
            totalLessons: total, isActive: true,
          }).returning({ id: courseTemplates.id });
          templateId = created.id; summary.courseTemplatesCreated++;
          await saveMapping("course_template", templateLocalId, templateId);
        }
        templateIds.set(templateLocalId, templateId);

        let remoteCourseId = await mapping("student_course", cycleId);
        if (!remoteCourseId) {
          const localStudent = resolveLocalStudent(studentsInput, first);
          const remoteStudentId = localStudent ? studentIds.get(localStudent.id) : undefined;
          if (!remoteStudentId) throw new Error("Не вдалося визначити учня для курсу " + cycleId);
          const completed = Math.min(total, group.filter(item => item.status === "completed").length);
          const paid = Math.min(total, Math.max(0, Math.floor(Number(paymentsInput[cycleId]?.paidLessons) || 0)));
          const startDates = group.map(item => localDateTime(item.date, item.time)).filter((d): d is Date => !!d).sort((a,b)=>a.getTime()-b.getTime());
          const [created] = await tx.insert(studentCourses).values({
            organizationId: orgId, studentId: remoteStudentId, instructorId,
            courseTemplateId: templateId, nameSnapshot: text(first.type, 160),
            totalLessons: total, completedLessons: completed,
            status: completed >= total ? "completed" : "active",
            startedOn: startDates[0] ? startDates[0].toISOString().slice(0,10) : null,
            paidLessons: paid, isClosed: paymentsInput[cycleId]?.closed === true,
          }).returning({ id: studentCourses.id });
          remoteCourseId = created.id; summary.studentCoursesCreated++;
          await saveMapping("student_course", cycleId, remoteCourseId);
        } else summary.alreadySynced++;
        courseIds.set(cycleId, remoteCourseId);
      }

      for (const local of lessonsInput) {
        let remoteId = await mapping("lesson", local.id);
        if (remoteId) { lessonIds.set(local.id, remoteId); summary.alreadySynced++; continue; }
        const localStudent = resolveLocalStudent(studentsInput, local);
        const remoteStudentId = localStudent ? studentIds.get(localStudent.id) : undefined;
        if (!remoteStudentId) throw new Error("Не вдалося визначити учня для заняття " + local.id);
        const fallbackStart = localDateTime(local.date, local.time);
        const start = typeof local.startsAt === "string" && Number.isFinite(Date.parse(local.startsAt))
          ? new Date(local.startsAt) : fallbackStart;
        if (!start) throw new Error("Некоректні дата або час заняття " + local.id);
        const suppliedEnd = typeof local.endsAt === "string" && Number.isFinite(Date.parse(local.endsAt))
          ? new Date(local.endsAt) : null;
        const end = suppliedEnd ?? new Date(start.getTime() + local.duration * 60_000);
        if (end.getTime() <= start.getTime()) throw new Error("Некоректна тривалість заняття " + local.id);
        const localTypeId = local.typeId || typesInput.find(type => type.name === local.type)?.id;
        const remoteTypeId = localTypeId ? typeIds.get(localTypeId) : undefined;
        const courseId = local.courseCycleId ? courseIds.get(local.courseCycleId) : undefined;
        const cycleLessons = local.courseCycleId
          ? [...(cycleGroups.get(local.courseCycleId) ?? [])].sort((a, b) =>
              a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id))
          : [];
        const courseTotal = local.courseLengthSnapshot || Math.max(1, cycleLessons.length, ...cycleLessons.map(item => Number(item.courseLengthSnapshot) || 0));
        const derivedNumber = local.courseLessonNumber || (cycleLessons.findIndex(item => item.id === local.id) + 1);
        const hasCourseNumber = !!courseId && Number.isInteger(derivedNumber) && derivedNumber > 0 &&
          Number.isInteger(courseTotal) && courseTotal > 0;
        const status = statuses.includes(local.status as typeof statuses[number]) ? local.status as typeof statuses[number] : "scheduled";
        const price = amount(local.price);
        const rent = amount(local.rent);
        const schoolName = text(local.school, 160) || null;
        const [created] = await tx.insert(lessons).values({
          organizationId: orgId, instructorId, studentId: remoteStudentId,
          studentCourseId: courseId ?? null, lessonTypeId: remoteTypeId ?? null,
          lessonTypeNameSnapshot: text(local.type, 160) || "Практичне заняття",
          courseNameSnapshot: courseId ? text(local.type, 160) : null,
          lessonNumber: hasCourseNumber ? Number(derivedNumber) : null,
          courseTotalSnapshot: hasCourseNumber ? Number(courseTotal) : null,
          durationMinutes: local.duration, startsAt: start, endsAt: end, status,
          priceAmount: price, rentAmount: rent, schoolNameSnapshot: schoolName,
          notes: text(local.comment, 4000) || null,
        }).returning({ id: lessons.id });
        remoteId = created.id; summary.lessonsCreated++;
        await saveMapping("lesson", local.id, remoteId);
        lessonIds.set(local.id, remoteId);

        const paidAmount = local.paymentReceived === true ? amount(local.receivedAmount || local.price) : null;
        if (paidAmount && Number(paidAmount) > 0) {
          const paymentLocalId = `${local.id}:lesson-payment`;
          let paymentId = await mapping("payment", paymentLocalId);
          if (!paymentId) {
            const [payment] = await tx.insert(payments).values({
              organizationId: orgId, studentId: remoteStudentId,
              studentCourseId: courseId ?? null, lessonId: remoteId,
              amount: paidAmount, currency: "UAH", status: "paid",
              // The local model stores a paid flag and amount, but no actual payment date.
              paidAt: null, notes: "Імпортовано з Instructor Pro Android; дата оплати локально не зберігалася",
            }).returning({ id: payments.id });
            paymentId = payment.id; summary.paymentsCreated++;
            await saveMapping("payment", paymentLocalId, paymentId);
          }
        }

        if (start.getTime() > Date.now() && (status === "scheduled" || status === "needs_confirmation")) {
          summary.calendarEventsQueued += await enqueueLessonCalendarSync({
            organizationId: orgId, instructorId, lessonId: remoteId, desiredAction: "upsert",
          }, tx);
        }
      }
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Не вдалося виконати початкову синхронізацію";
    return error(message.slice(0, 300), 400);
  }

  return NextResponse.json({ success: true, summary }, { status: 200, headers });
}
