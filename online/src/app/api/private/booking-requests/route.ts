import { NextResponse } from "next/server";
import { and, eq, gte, gt, isNull, lt, sql } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import {
  bookingRequests, courseTemplates, instructorSchoolAssignments, instructors,
  lessonTypes, lessons, schools, studentCourses, students,
} from "@/lib/db/schema";
import { getChronologicalCourseLessonNumbers } from "@/lib/course-lesson-numbering";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
function phoneKey(value: string | null | undefined) {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length === 10 && digits.startsWith("0") ? `38${digits}` : digits;
}

async function adminContext(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return { response: fail("Unauthorized", 401) } as const;
  if (context.role !== "owner" && context.role !== "admin") {
    return { response: fail("Лише адміністратор мотошколи може керувати заявками.", 403) } as const;
  }
  return { context } as const;
}

export async function GET(request: Request) {
  const auth = await adminContext(request);
  if ("response" in auth) return auth.response;
  const db = getDb();
  const rows = await db.select({
    id: bookingRequests.id, instructorId: bookingRequests.instructorId,
    studentId: bookingRequests.studentId, studentName: bookingRequests.studentName,
    studentPhone: bookingRequests.studentPhone, studentEmail: bookingRequests.studentEmail,
    schoolId: bookingRequests.schoolId, lessonTypeId: bookingRequests.lessonTypeId,
    courseTemplateId: bookingRequests.courseTemplateId, itemType: bookingRequests.itemType,
    itemName: bookingRequests.itemNameSnapshot, priceAmount: bookingRequests.priceAmount,
    currency: bookingRequests.currency, startsAt: bookingRequests.startsAt,
    durationMinutes: bookingRequests.durationMinutes, status: bookingRequests.status,
    studentMessage: bookingRequests.studentMessage, createdAt: bookingRequests.createdAt,
    instructorName: instructors.displayName, schoolName: schools.name,
  }).from(bookingRequests)
    .innerJoin(instructors, and(
      eq(instructors.id, bookingRequests.instructorId),
      eq(instructors.organizationId, auth.context.organizationId),
    ))
    .leftJoin(schools, and(
      eq(schools.id, bookingRequests.schoolId),
      eq(schools.organizationId, auth.context.organizationId),
    ))
    .where(and(
      eq(bookingRequests.organizationId, auth.context.organizationId),
      eq(bookingRequests.status, "pending_confirmation"),
    ))
    .orderBy(bookingRequests.startsAt);

  const activeStudents = await db.select({
    id: students.id, fullName: students.fullName, phone: students.phone, email: students.email,
  }).from(students).where(and(
    eq(students.organizationId, auth.context.organizationId),
    eq(students.status, "active"), isNull(students.deletedAt),
  ));
  const mapped = rows.map(row => {
    const key = phoneKey(row.studentPhone);
    const matches = key ? activeStudents.filter(student => phoneKey(student.phone) === key) : [];
    return {
      ...row,
      studentMatch: matches.length === 1 ? "existing" : matches.length > 1 ? "ambiguous" : "new",
      studentMatches: matches,
    };
  });
  return NextResponse.json({ requests: mapped }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const auth = await adminContext(request);
  if ("response" in auth) return auth.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return fail("Invalid JSON body."); }
  const requestId = typeof body.requestId === "string" ? body.requestId : "";
  const action = body.action;
  const selectedStudentId = typeof body.studentId === "string" ? body.studentId : null;
  const createNewStudent = body.createNewStudent === true;
  if (!UUID.test(requestId) || (action !== "confirm" && action !== "reject") ||
      (selectedStudentId !== null && !UUID.test(selectedStudentId)) || (createNewStudent && selectedStudentId !== null)) {
    return fail("Некоректні дані заявки.");
  }

  const db = getDb();
  try {
    const result = await db.transaction(async tx => {
      const [booking] = await tx.select().from(bookingRequests).where(and(
        eq(bookingRequests.id, requestId),
        eq(bookingRequests.organizationId, auth.context.organizationId),
      )).limit(1).for("update");
      if (!booking) return { error: "Заявку не знайдено.", status: 404 as const };
      if (booking.status !== "pending_confirmation") {
        return { error: "Цю заявку вже опрацьовано.", status: 409 as const };
      }

      if (action === "reject") {
        await tx.update(bookingRequests).set({
          status: "rejected", decidedAt: new Date(), updatedAt: new Date(),
        }).where(and(
          eq(bookingRequests.id, booking.id),
          eq(bookingRequests.organizationId, auth.context.organizationId),
          eq(bookingRequests.status, "pending_confirmation"),
        ));
        return { ok: true, action: "rejected" as const };
      }

      if (!booking.schoolId) return { error: "У заявці не вказано філію.", status: 409 as const };
      const [instructor] = await tx.select({ id: instructors.id }).from(instructors).where(and(
        eq(instructors.id, booking.instructorId),
        eq(instructors.organizationId, auth.context.organizationId),
        eq(instructors.isActive, true),
      )).limit(1);
      const [school] = await tx.select({
        id: schools.id, name: schools.name, color: schools.color,
      }).from(schools).where(and(
        eq(schools.id, booking.schoolId),
        eq(schools.organizationId, auth.context.organizationId),
        eq(schools.isActive, true),
      )).limit(1);
      if (!instructor || !school) return { error: "Інструктор або філія вже недоступні.", status: 409 as const };
      const [assignment] = await tx.select({ id: instructorSchoolAssignments.id })
        .from(instructorSchoolAssignments).where(and(
          eq(instructorSchoolAssignments.organizationId, auth.context.organizationId),
          eq(instructorSchoolAssignments.instructorId, booking.instructorId),
          eq(instructorSchoolAssignments.schoolId, booking.schoolId),
        )).limit(1);
      if (!assignment) return { error: "Інструктор більше не призначений до цієї філії.", status: 409 as const };

      const startsAt = booking.startsAt;
      const endsAt = new Date(startsAt.getTime() + booking.durationMinutes * 60_000);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${auth.context.organizationId + ":" + booking.instructorId}))`);
      const [conflict] = await tx.select({ id: lessons.id }).from(lessons).where(and(
        eq(lessons.organizationId, auth.context.organizationId),
        eq(lessons.instructorId, booking.instructorId),
        isNull(lessons.deletedAt),
        lt(lessons.startsAt, endsAt),
        gt(lessons.endsAt, startsAt),
        sql`${lessons.status} not in ('cancelled', 'no_show')`,
      )).limit(1);
      if (conflict) return { error: "Цей час уже зайнятий. Заявку не підтверджено.", status: 409 as const };

      const phone = phoneKey(booking.studentPhone);
      if (phone) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${auth.context.organizationId + ":student:" + phone}))`);
      const candidates = phone ? await tx.select({
        id: students.id, fullName: students.fullName, phone: students.phone,
      }).from(students).where(and(
        eq(students.organizationId, auth.context.organizationId),
        eq(students.status, "active"), isNull(students.deletedAt),
      )) : [];
      const matches = candidates.filter(item => phoneKey(item.phone) === phone);
      let studentId: string | null = null;
      if (createNewStudent) {
        studentId = null;
      } else if (selectedStudentId) {
        const selected = matches.find(item => item.id === selectedStudentId);
        if (!selected) return { error: "Обрана картка не відповідає номеру телефону заявки.", status: 409 as const };
        studentId = selected.id;
      } else if (matches.length === 1) {
        studentId = matches[0].id;
      } else if (matches.length > 1) {
        return { error: "Знайдено кілька учнів із цим номером. Оберіть картку учня перед підтвердженням.", status: 409 as const };
      }

      let studentCourseId: string | null = null;
      let courseName: string | null = null;
      let courseTotal: number | null = null;
      let lessonTypeId = booking.lessonTypeId;
      let lessonTypeName = booking.itemNameSnapshot ?? "Заняття";
      let lessonPrice: string | null = booking.itemType === "lesson" && booking.priceAmount !== null
        ? (Number(booking.priceAmount) * booking.durationMinutes / 60).toFixed(2)
        : booking.priceAmount;
      let courseData: { id: string; name: string; totalLessons: number; priceAmount: string | null; currency: string; lessonTypeId: string } | null = null;
      if (booking.itemType === "course") {
        if (!booking.courseTemplateId) return { error: "У заявці не вказано шаблон курсу.", status: 409 as const };
        const [template] = await tx.select({
          id: courseTemplates.id, name: courseTemplates.name,
          totalLessons: courseTemplates.totalLessons, priceAmount: courseTemplates.priceAmount,
          currency: courseTemplates.currency, lessonTypeId: courseTemplates.lessonTypeId,
        }).from(courseTemplates).where(and(
          eq(courseTemplates.id, booking.courseTemplateId),
          eq(courseTemplates.organizationId, auth.context.organizationId),
          eq(courseTemplates.isActive, true),
        )).limit(1);
        if (!template || !template.lessonTypeId) return { error: "Шаблон курсу більше недоступний.", status: 409 as const };
        const [type] = await tx.select({
          name: lessonTypes.name, defaultDurationMinutes: lessonTypes.defaultDurationMinutes,
        }).from(lessonTypes).where(and(
          eq(lessonTypes.id, template.lessonTypeId),
          eq(lessonTypes.organizationId, auth.context.organizationId),
          eq(lessonTypes.isActive, true),
        )).limit(1);
        if (!type) return { error: "Тип заняття курсу більше недоступний.", status: 409 as const };
        if (type.defaultDurationMinutes !== booking.durationMinutes) {
          return { error: "Тривалість курсу змінилася після подання заявки. Оновіть заявку та оберіть час повторно.", status: 409 as const };
        }
        courseData = { ...template, lessonTypeId: template.lessonTypeId };
        lessonTypeId = template.lessonTypeId;
        lessonTypeName = type.name;
        lessonPrice = null;
      } else {
        if (!booking.lessonTypeId) return { error: "У заявці не вказано тип заняття.", status: 409 as const };
        const [type] = await tx.select({
          name: lessonTypes.name, defaultDurationMinutes: lessonTypes.defaultDurationMinutes,
        }).from(lessonTypes).where(and(
          eq(lessonTypes.id, booking.lessonTypeId),
          eq(lessonTypes.organizationId, auth.context.organizationId),
          eq(lessonTypes.isActive, true),
        )).limit(1);
        if (!type) return { error: "Тип разового заняття більше недоступний.", status: 409 as const };
        if (type.defaultDurationMinutes !== booking.durationMinutes) {
          return { error: "Тривалість заняття змінилася після подання заявки. Оновіть заявку та оберіть час повторно.", status: 409 as const };
        }
        lessonTypeName = type.name;
      }

      if (studentId && booking.itemType === "course") {
        const [existingCourse] = await tx.select({ id: studentCourses.id })
          .from(studentCourses).where(and(
            eq(studentCourses.organizationId, auth.context.organizationId),
            eq(studentCourses.studentId, studentId),
            eq(studentCourses.status, "active"),
          )).limit(1).for("update");
        if (existingCourse) return { error: "В учня вже є активний курс. Спочатку закрийте його або змініть учня в заявці.", status: 409 as const };
      }

      if (!studentId) {
        const [createdStudent] = await tx.insert(students).values({
          organizationId: auth.context.organizationId,
          primaryInstructorId: booking.instructorId,
          createdByUserId: auth.context.userId,
          createdByRole: "admin",
          fullName: booking.studentName,
          phone: phone ? `+${phone}` : booking.studentPhone,
          email: booking.studentEmail,
        }).returning({ id: students.id });
        studentId = createdStudent.id;
      }

      if (courseData) {
        const [course] = await tx.insert(studentCourses).values({
          organizationId: auth.context.organizationId, studentId: studentId!, instructorId: booking.instructorId,
          courseTemplateId: courseData.id, nameSnapshot: courseData.name,
          totalLessons: courseData.totalLessons, completedLessons: 0, paidLessons: 0,
          priceAmount: courseData.priceAmount, currency: courseData.currency,
          startedOn: startsAt.toISOString().slice(0, 10), status: "active",
        }).returning({ id: studentCourses.id });
        studentCourseId = course.id;
        courseName = courseData.name;
        courseTotal = courseData.totalLessons;
      }

      const [lesson] = await tx.insert(lessons).values({
        organizationId: auth.context.organizationId, instructorId: booking.instructorId,
        schoolId: school.id, schoolNameSnapshot: school.name, schoolColorSnapshot: school.color,
        studentId: studentId!, studentCourseId, lessonTypeId,
        lessonTypeNameSnapshot: lessonTypeName, courseNameSnapshot: courseName,
        lessonNumber: studentCourseId ? 1 : null,
        courseTotalSnapshot: courseTotal,
        durationMinutes: booking.durationMinutes, startsAt, endsAt,
        status: "scheduled", priceAmount: lessonPrice, currency: booking.currency,
      }).returning({ id: lessons.id, startsAt: lessons.startsAt, endsAt: lessons.endsAt });

      if (studentCourseId) {
        const sessions = await tx.select({ id: lessons.id, startsAt: lessons.startsAt }).from(lessons).where(and(
          eq(lessons.organizationId, auth.context.organizationId),
          eq(lessons.studentCourseId, studentCourseId), isNull(lessons.deletedAt),
        ));
        for (const item of getChronologicalCourseLessonNumbers(sessions)) {
          await tx.update(lessons).set({ lessonNumber: item.lessonNumber, updatedAt: new Date() }).where(and(
            eq(lessons.id, item.id), eq(lessons.organizationId, auth.context.organizationId),
          ));
        }
      }
      await tx.update(bookingRequests).set({
        studentId: studentId!, status: "confirmed", decidedAt: new Date(), updatedAt: new Date(),
      }).where(and(
        eq(bookingRequests.id, booking.id),
        eq(bookingRequests.organizationId, auth.context.organizationId),
        eq(bookingRequests.status, "pending_confirmation"),
      ));
      return { ok: true, action: "confirmed" as const, studentId, lessonId: lesson.id };
    });
    if ("error" in result && typeof result.error === "string") return fail(result.error, result.status);
    return NextResponse.json(result, { headers });
  } catch (cause) {
    console.error("[booking-requests] Failed to process request", cause);
    return fail("Не вдалося опрацювати заявку. Спробуйте ще раз.", 500);
  }
}
