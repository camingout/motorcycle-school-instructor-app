import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import {
  students, lessonTypes, courseTemplates, studentCourses, lessons, payments,
  schools, mobileSyncMappings, instructorSchoolAssignments,
} from "@/lib/db/schema";
import { assignCourseLessonNumbers, getMobileSyncMappingAction } from "@/lib/mobile-initial-sync";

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
  school?: string; schoolId?: string; color?: string; type: string; typeId?: string; price?: string; rent?: string; comment?: string; studentPhone?: string;
  status?: string; courseCycleId?: string; courseLessonNumber?: number; courseLengthSnapshot?: number;
  paymentReceived?: boolean; receivedAmount?: string;
};
type CoursePaymentInput = { paidLessons?: number; closed?: boolean };
class SyncValidationError extends Error {}
class PreviewRollback extends Error {}
function invalid(message: string): never { throw new SyncValidationError(message); }

function normalizePhone(value: unknown) {
  return text(value, 40).replace(/[^+\d]/g, "");
}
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
  invalid("Знайдено кількох учнів з однаковим ім’ям для заняття " + lesson.id + ". Потрібне однозначне зіставлення.");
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
  // The legacy bulk importer uploads the personal Android CRM into Neon.
  // Keep it unavailable to mobile clients; connected-school lessons are created
  // by the web/admin workflow and updated through scoped lesson endpoints.
  if (isMobileBearer) return error("Bulk upload from Android is disabled", 403);
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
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
  const previewOnly = body.preview === true;
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object" && !Array.isArray(value);
  const uniqueIds = (items: unknown[]) => items.every(item =>
    isRecord(item) && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 200
  ) && new Set(items.map(item => (item as { id: string }).id)).size === items.length;
  if (![schoolsInput, studentsInput, typesInput, lessonsInput].every(uniqueIds)) {
    return error("Every local record must have a unique, non-empty ID", 400);
  }
  if (studentsInput.some(item => !isRecord(item) || !text(item.name, 160)) ||
      typesInput.some(item => !isRecord(item) || !text(item.name, 160) ||
        (item.courseLength !== undefined && (!Number.isInteger(item.courseLength) || item.courseLength < 1 || item.courseLength > 100))) ||
      schoolsInput.some(item => !isRecord(item) || !text(item.name, 160)) ||
      lessonsInput.some(item => !isRecord(item) || !text(item.student, 160) || !text(item.type, 160) ||
        !Number.isInteger(item.duration) || item.duration < 1 || item.duration > 1440)) {
    return error("One or more local records contain invalid fields", 400);
  }

  const db = getDb();
  const orgId = context.organizationId;
  const instructorId = context.instructorId;
  const summary = {
    schoolsCreated: 0, studentsCreated: 0, lessonTypesCreated: 0,
    courseTemplatesCreated: 0, studentCoursesCreated: 0, lessonsCreated: 0,
    paymentsCreated: 0, alreadySynced: 0,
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
        const [byLocal] = await tx.select({ remoteId: mobileSyncMappings.remoteId })
          .from(mobileSyncMappings).where(and(
            eq(mobileSyncMappings.organizationId, orgId),
            eq(mobileSyncMappings.instructorId, instructorId),
            eq(mobileSyncMappings.entityType, entityType),
            eq(mobileSyncMappings.localId, localId),
          )).limit(1);
        const [byRemote] = await tx.select({ localId: mobileSyncMappings.localId })
          .from(mobileSyncMappings).where(and(
            eq(mobileSyncMappings.organizationId, orgId),
            eq(mobileSyncMappings.instructorId, instructorId),
            eq(mobileSyncMappings.entityType, entityType),
            eq(mobileSyncMappings.remoteId, remoteId),
          )).limit(1);
        const action = getMobileSyncMappingAction({
          localRemoteId: byLocal?.remoteId,
          remoteLocalId: byRemote?.localId,
        }, remoteId);
        if (action === "conflict") {
          invalid(`Локальний запис ${localId} вже пов’язаний з іншим серверним записом.`);
        }
        // The canonical remote record may already belong to another local copy.
        // Keep the existing one-to-one mapping instead of violating the remote unique key.
        if (action === "already-mapped") return;
        // Ignore a concurrent insert; the unique constraints remain the final guard.
        await tx.insert(mobileSyncMappings).values({
          organizationId: orgId, instructorId, entityType, localId, remoteId,
        }).onConflictDoNothing();
        const [savedByLocal] = await tx.select({ remoteId: mobileSyncMappings.remoteId })
          .from(mobileSyncMappings).where(and(
            eq(mobileSyncMappings.organizationId, orgId),
            eq(mobileSyncMappings.instructorId, instructorId),
            eq(mobileSyncMappings.entityType, entityType),
            eq(mobileSyncMappings.localId, localId),
          )).limit(1);
        if (savedByLocal && savedByLocal.remoteId !== remoteId) {
          invalid(`Локальний запис ${localId} вже пов’язаний з іншим серверним записом.`);
        }
      };
      // Personal Android school-directory entries are intentionally not imported into
      // the organization's shared school catalog. Organization-linked schools are
      // managed by the organization and will be synchronized through the dedicated
      // instructor directory endpoint.
      const studentIds = new Map<string, string>();
      const existingStudents = await tx.select({
        id: students.id, fullName: students.fullName, phone: students.phone,
      }).from(students).where(and(
        eq(students.organizationId, orgId),
        eq(students.primaryInstructorId, instructorId),
      ));
      const typeIds = new Map<string, string>();
      const courseIds = new Map<string, string>();
      const lessonIds = new Map<string, string>();

      for (const local of studentsInput) {
        let remoteId = await mapping("student", local.id);
        if (remoteId) { studentIds.set(local.id, remoteId); summary.alreadySynced++; continue; }
        // Reuse a matching student already created through the web app or an earlier import.
        // A phone match is required when the incoming record has a phone; name-only matching
        // is allowed only when that name is unique for this instructor.
        const phone = text(local.phone, 40) || null;
        const normalizedName = normalizeName(local.name);
        const incomingPhone = normalizePhone(phone);
        const sameName = existingStudents.filter(item => normalizeName(item.fullName) === normalizedName);
        const matches = incomingPhone
          ? sameName.filter(item => normalizePhone(item.phone) === incomingPhone)
          : sameName;
        if (matches.length > 1 || (!incomingPhone && sameName.length > 1)) {
          invalid(`Не вдалося однозначно зіставити учня «${text(local.name, 160)}». Перевірте дублікати і телефон.`);
        }
        let existingStudentId = matches[0]?.id;
        if (!existingStudentId && !incomingPhone && sameName.length === 1) existingStudentId = sameName[0].id;
        const telegramRaw = text(local.telegram, 120);
        const telegramMatch = telegramRaw.match(/^(?:https?:\/\/)?t\.me\/([A-Za-z0-9_]{5,32})\/?$|^@?([A-Za-z0-9_]{5,32})$/i);
        const telegram = telegramRaw ? (telegramMatch ? `@${telegramMatch[1] ?? telegramMatch[2]}` : null) : null;
        if (existingStudentId) {
          remoteId = existingStudentId;
        } else {
          const creatorRole = context.role === "instructor" ? "instructor" : "admin";
          const [created] = await tx.insert(students).values({
            organizationId: orgId,
            primaryInstructorId: instructorId,
            createdByUserId: context.userId,
            createdByInstructorId: creatorRole === "instructor" ? instructorId : null,
            createdByRole: creatorRole,
            fullName: text(local.name, 160), phone, telegram,
          }).returning({ id: students.id });
          remoteId = created.id; summary.studentsCreated++;
          existingStudents.push({ id: created.id, fullName: text(local.name, 160), phone });
        }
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
      const courseNumberByLessonId = new Map<string, Map<string, number>>();
      const courseTotalByCycleId = new Map<string, number>();
      for (const cycleId of Array.from(cycleGroups.keys())) {
        const group = cycleGroups.get(cycleId)!;
        const first = group[0];
        const resolvedStudents = group.map(item => resolveLocalStudent(studentsInput, item));
        if (resolvedStudents.some(item => !item) ||
            new Set(resolvedStudents.map(item => item!.id)).size !== 1) {
          invalid("Курс " + cycleId + " містить заняття різних учнів або учня не вдалося визначити однозначно.");
        }
        const resolveLocalType = (item: LessonInput) =>
          item.typeId || typesInput.find(type => normalizeName(type.name) === normalizeName(item.type))?.id;
        const localTypeIds = group.map(resolveLocalType);
        const remoteTypeIds = localTypeIds.map(id => id ? typeIds.get(id) : undefined);
        const groupTypeKeys = new Set(group.map((item, index) =>
          remoteTypeIds[index] || normalizeName(item.type)
        ));
        if (groupTypeKeys.size !== 1 || localTypeIds.some(id => !id)) {
          invalid("Курс " + cycleId + " містить різні або невідомі типи занять. Перевірте довідник типів.");
        }
        const localTypeId = localTypeIds[0];
        const remoteTypeId = localTypeId ? typeIds.get(localTypeId) : undefined;
        const typeLength = localTypeId
          ? Number(typesInput.find(item => item.id === localTypeId)?.courseLength) || 0
          : 0;
        const snapshotLengths = group
          .map(item => item.courseLengthSnapshot)
          .filter((value): value is number => value !== undefined);
        if (snapshotLengths.some(value => !Number.isInteger(value) || value < 1 || value > 100) ||
            new Set(snapshotLengths).size > 1) {
          invalid("Курс " + cycleId + " має суперечливу загальну кількість занять.");
        }
        const total = snapshotLengths[0] ?? (typeLength || Math.max(1, group.length,
          ...group.map(item => Number(item.courseLessonNumber) || 0)));
        const validCourseLessons = group.filter(item => !["cancelled", "no_show"].includes(item.status || "scheduled"));
        const plannedUnits = Math.round(validCourseLessons.reduce((sum, item) => sum + Math.round(item.duration / 60 * 10) / 10, 0) * 10) / 10;
        if (plannedUnits > total) invalid("Курс " + cycleId + " перевищує заплановану тривалість програми за годинами.");
        const explicitNumbers = group.map(item => item.courseLessonNumber);
        if (explicitNumbers.some(value => value !== undefined &&
            (!Number.isInteger(value) || value < 1)) ||
            new Set(explicitNumbers.filter((value): value is number => value !== undefined)).size !==
              explicitNumbers.filter((value): value is number => value !== undefined).length) {
          invalid("Курс " + cycleId + " містить некоректні або повторювані номери занять.");
        }
        let assignedNumbers: Map<string, number>;
        try {
          assignedNumbers = assignCourseLessonNumbers(group, total);
        } catch (cause) {
          invalid("Курс " + cycleId + ": " + (cause instanceof Error ? cause.message : "некоректна нумерація."));
        }
        courseNumberByLessonId.set(cycleId, assignedNumbers!);
        courseTotalByCycleId.set(cycleId, total);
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
          if (!remoteStudentId) invalid("Не вдалося визначити учня для курсу " + cycleId);
          const completedUnits = Math.round(group.filter(item => item.status === "completed").reduce((sum, item) => sum + Math.round(item.duration / 60 * 10) / 10, 0) * 10) / 10;
          // completedLessons remains a legacy integer cache; progress APIs derive
          // the authoritative fractional hour total from lesson durations.
          const completed = Math.min(total, Math.floor(completedUnits));
          const paid = Math.min(total, Math.max(0, Math.floor(Number(paymentsInput[cycleId]?.paidLessons) || 0)));
          const startDates = group.map(item => localDateTime(item.date, item.time)).filter((d): d is Date => !!d).sort((a,b)=>a.getTime()-b.getTime());
          const [created] = await tx.insert(studentCourses).values({
            organizationId: orgId, studentId: remoteStudentId, instructorId,
            courseTemplateId: templateId, nameSnapshot: text(first.type, 160),
            totalLessons: total, completedLessons: completed,
            status: completedUnits >= total ? "completed" : "active",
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
        if (remoteId) {
          lessonIds.set(local.id, remoteId);
          summary.alreadySynced++;
          // Backfill a paid-status record for lessons imported before payment amounts became optional.
          if (local.paymentReceived === true) {
            const localStudent = resolveLocalStudent(studentsInput, local);
            const remoteStudentId = localStudent ? studentIds.get(localStudent.id) : undefined;
            if (!remoteStudentId) invalid("Не вдалося визначити учня для оплати заняття " + local.id);
            const paymentLocalId = `${local.id}:lesson-payment`;
            let paymentId = await mapping("payment", paymentLocalId);
            if (!paymentId) {
              const paidAmount = amount(local.receivedAmount || local.price);
              const courseId = local.courseCycleId ? courseIds.get(local.courseCycleId) : undefined;
              const [payment] = await tx.insert(payments).values({
                organizationId: orgId, studentId: remoteStudentId,
                studentCourseId: courseId ?? null, lessonId: remoteId,
                amount: paidAmount && Number(paidAmount) > 0 ? paidAmount : null,
                currency: "UAH", status: "paid",
                paidAt: null, notes: "Імпортовано з Instructor Pro Android; дата оплати локально не зберігалася",
              }).returning({ id: payments.id });
              paymentId = payment.id; summary.paymentsCreated++;
              await saveMapping("payment", paymentLocalId, paymentId);
            }
          }
          continue;
        }
        const localStudent = resolveLocalStudent(studentsInput, local);
        const remoteStudentId = localStudent ? studentIds.get(localStudent.id) : undefined;
        if (!remoteStudentId) invalid("Не вдалося визначити учня для заняття " + local.id);
        const fallbackStart = localDateTime(local.date, local.time);
        const start = typeof local.startsAt === "string" && Number.isFinite(Date.parse(local.startsAt))
          ? new Date(local.startsAt) : fallbackStart;
        if (!start) invalid("Некоректні дата або час заняття " + local.id);
        const suppliedEnd = typeof local.endsAt === "string" && Number.isFinite(Date.parse(local.endsAt))
          ? new Date(local.endsAt) : null;
        const end = suppliedEnd ?? new Date(start.getTime() + local.duration * 60_000);
        if (end.getTime() <= start.getTime()) invalid("Некоректна тривалість заняття " + local.id);
        const localTypeId = local.typeId || typesInput.find(type => normalizeName(type.name) === normalizeName(local.type))?.id;
        const remoteTypeId = localTypeId ? typeIds.get(localTypeId) : undefined;
        const courseId = local.courseCycleId ? courseIds.get(local.courseCycleId) : undefined;
        const courseNumbers = local.courseCycleId ? courseNumberByLessonId.get(local.courseCycleId) : undefined;
        const derivedNumber = local.courseCycleId ? courseNumbers?.get(local.id) : undefined;
        const courseTotal = local.courseCycleId ? courseTotalByCycleId.get(local.courseCycleId) : undefined;
        const hasCourseNumber = !!courseId && Number.isInteger(derivedNumber) && Number.isInteger(courseTotal);
        if (local.status !== undefined && !statuses.includes(local.status as typeof statuses[number])) {
          invalid("Заняття " + local.id + " має невідомий статус.");
        }
        const status = (local.status || "scheduled") as typeof statuses[number];
        const price = amount(local.price);
        const rent = amount(local.rent);
        const localSchoolId = typeof local.schoolId === "string" && UUID.test(local.schoolId)
          ? local.schoolId
          : null;
        if (!localSchoolId) {
          invalid("Заняття " + local.id + " не містить schoolId. Оновіть Android-застосунок і повторіть синхронізацію після вибору школи/філії.");
        }
        const [linkedSchool] = await tx.select({
          id: schools.id, name: schools.name, color: schools.color, isMain: schools.isMain,
        }).from(schools).where(and(
          eq(schools.organizationId, orgId),
          eq(schools.id, localSchoolId),
          eq(schools.isActive, true),
        )).limit(1);
        if (!linkedSchool) {
          invalid("Школу/філію для заняття " + local.id + " не знайдено в поточній організації. Оновіть довідник шкіл і повторіть синхронізацію.");
        }
        const assignments = await tx.select({ schoolId: instructorSchoolAssignments.schoolId })
          .from(instructorSchoolAssignments).where(and(
            eq(instructorSchoolAssignments.organizationId, orgId),
            eq(instructorSchoolAssignments.instructorId, instructorId),
          ));
        if (assignments.length > 0) {
          if (!assignments.some((item) => item.schoolId === linkedSchool.id)) {
            invalid("Інструктор не має призначення до школи/філії для заняття " + local.id + ". Зверніться до адміністратора організації.");
          }
        } else {
          if (!linkedSchool.isMain) {
            invalid("Для цього інструктора ще не налаштовано доступ до філії. Спочатку призначте його до школи в організаційному кабінеті.");
          }
          await tx.insert(instructorSchoolAssignments).values({
            organizationId: orgId, instructorId, schoolId: linkedSchool.id,
          }).onConflictDoNothing();
        }
        const schoolName = linkedSchool.name;
        const schoolId = linkedSchool.id;
        const schoolColorSnapshot = linkedSchool.color;
        const [created] = await tx.insert(lessons).values({
          organizationId: orgId, instructorId, studentId: remoteStudentId,
          studentCourseId: courseId ?? null, lessonTypeId: remoteTypeId ?? null,
          lessonTypeNameSnapshot: text(local.type, 160) || "Практичне заняття",
          courseNameSnapshot: courseId ? text(local.type, 160) : null,
          lessonNumber: hasCourseNumber ? Number(derivedNumber) : null,
          courseTotalSnapshot: hasCourseNumber ? Number(courseTotal) : null,
          durationMinutes: local.duration, startsAt: start, endsAt: end, status,
          priceAmount: price, rentAmount: rent, schoolId,
          schoolNameSnapshot: schoolName, schoolIdSnapshot: schoolId, schoolColorSnapshot,
          notes: text(local.comment, 4000) || null,
        }).returning({ id: lessons.id });
        remoteId = created.id; summary.lessonsCreated++;
        await saveMapping("lesson", local.id, remoteId);
        lessonIds.set(local.id, remoteId);

        const paidAmount = local.paymentReceived === true
          ? amount(local.receivedAmount || local.price)
          : null;
        if (local.paymentReceived === true) {
          const paymentLocalId = `${local.id}:lesson-payment`;
          let paymentId = await mapping("payment", paymentLocalId);
          if (!paymentId) {
            const [payment] = await tx.insert(payments).values({
              organizationId: orgId, studentId: remoteStudentId,
              studentCourseId: courseId ?? null, lessonId: remoteId,
              amount: paidAmount && Number(paidAmount) > 0 ? paidAmount : null,
              currency: "UAH", status: "paid",
              // Оплата визначається статусом; сума є необов'язковою.
              paidAt: null, notes: "Імпортовано з Instructor Pro Android; дата оплати локально не зберігалася",
            }).returning({ id: payments.id });
            paymentId = payment.id; summary.paymentsCreated++;
            await saveMapping("payment", paymentLocalId, paymentId);
          }
        }

      }
      for (const [cycleId, courseId] of Array.from(courseIds.entries())) {
        const total = courseTotalByCycleId.get(cycleId);
        if (!total) continue;
        const [course] = await tx.select({
          isClosed: studentCourses.isClosed, status: studentCourses.status,
        }).from(studentCourses).where(and(
          eq(studentCourses.id, courseId), eq(studentCourses.organizationId, orgId),
        )).limit(1);
        if (!course || !["active", "completed"].includes(course.status)) continue;
        const syncedCourseLessons = await tx.select({
          durationMinutes: lessons.durationMinutes, status: lessons.status,
        }).from(lessons).where(and(
          eq(lessons.organizationId, orgId), eq(lessons.studentCourseId, courseId), isNull(lessons.deletedAt),
        ));
        const completedUnits = Math.round(syncedCourseLessons
          .filter(item => item.status === "completed")
          .reduce((sum, item) => sum + Math.round(item.durationMinutes / 60 * 10) / 10, 0) * 10) / 10;
        await tx.update(studentCourses).set({
          completedLessons: Math.min(total, Math.floor(completedUnits)),
          status: course.isClosed || completedUnits >= total ? "completed" : "active",
          updatedAt: new Date(),
        }).where(and(
          eq(studentCourses.id, courseId), eq(studentCourses.organizationId, orgId),
        ));
      }
      if (previewOnly) throw new PreviewRollback("Preview complete; transaction rolled back");
    });
  } catch (cause) {
    if (cause instanceof PreviewRollback) {
      return NextResponse.json({ success: true, preview: true, summary }, { status: 200, headers });
    }
    if (cause instanceof SyncValidationError) return error(cause.message.slice(0, 300), 400);
    // Do not expose database details or internal exceptions to the mobile client.
    console.error("[initial-sync] transaction failed", cause);
    return error("Внутрішня помилка синхронізації. Спробуйте пізніше.", 500);
  }

  return NextResponse.json({ success: true, summary }, { status: 200, headers });
}
