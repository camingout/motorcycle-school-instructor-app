import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, gt, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructorCalendarProposals, instructors, lessons, students, studentCourses, courseTemplates, lessonTypes, weeklySchedules, scheduleIntervals, organizationWeeklySchedules, organizationScheduleIntervals, organizationScheduleOverrides, organizationScheduleOverrideIntervals, schools, instructorSchoolAssignments } from "@/lib/db/schema";
import { getChronologicalCourseLessonNumbers } from "@/lib/course-lesson-numbering";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = ["scheduled", "completed", "cancelled", "no_show", "needs_confirmation"] as const;

function validDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

function localDateTime(value: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: get("year") + "-" + get("month") + "-" + get("day"),
    dayOfWeek: weekdays[get("weekday")] ?? -1,
    time: get("hour") + ":" + get("minute"),
  };
}

export async function GET(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  if (!isMobileBearer && context.role === "instructor") {
    return error("Assigned school lessons are available to instructors in the Android app", 403);
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const requestedInstructorId = url.searchParams.get("instructorId");
  const requestedSchoolId = url.searchParams.get("schoolId");
  if ((from && !validDate(from)) || (to && !validDate(to)) ||
      (requestedInstructorId && !UUID.test(requestedInstructorId)) ||
      (requestedSchoolId && !UUID.test(requestedSchoolId))) {
    return error("Invalid query", 400);
  }
  if (from && to && Date.parse(from) > Date.parse(to)) return error("Invalid date range", 400);

  let instructorFilter: string | null = null;
  if (isMobileBearer || context.role === "instructor") {
    if (!context.instructorId) return error("Active instructor profile required", 403);
    if (requestedInstructorId && requestedInstructorId !== context.instructorId) return error("Cannot access another instructor", 403);
    instructorFilter = context.instructorId;
  } else if (requestedInstructorId) {
    const [selectedInstructor] = await getDb().select({ id: instructors.id }).from(instructors).where(and(
      eq(instructors.id, requestedInstructorId),
      eq(instructors.organizationId, context.organizationId),
      eq(instructors.isActive, true),
    )).limit(1);
    if (!selectedInstructor) return error("Instructor not found", 404);
    instructorFilter = requestedInstructorId;
  }

  if (requestedSchoolId) {
    const [visibleSchool] = await getDb().select({ id: schools.id }).from(schools).where(and(
      eq(schools.id, requestedSchoolId), eq(schools.organizationId, context.organizationId),
      eq(schools.isActive, true),
    )).limit(1);
    if (!visibleSchool) return error("School not found", 404);
    if (isMobileBearer || context.role === "instructor") {
      if (!context.instructorId) return error("Active instructor profile required", 403);
      const assignments = await getDb().select({ schoolId: instructorSchoolAssignments.schoolId })
        .from(instructorSchoolAssignments).where(and(
          eq(instructorSchoolAssignments.organizationId, context.organizationId),
          eq(instructorSchoolAssignments.instructorId, context.instructorId),
        ));
      if (assignments.length > 0 && !assignments.some(item => item.schoolId === requestedSchoolId)) {
        return error("Instructor is not assigned to this school", 403);
      }
      if (assignments.length === 0) {
        const [mainSchool] = await getDb().select({ id: schools.id }).from(schools).where(and(
          eq(schools.organizationId, context.organizationId), eq(schools.isMain, true), eq(schools.isActive, true),
        )).limit(1);
        if (!mainSchool || mainSchool.id !== requestedSchoolId) return error("Instructor is not assigned to this school", 403);
      }
    }
  }

  const conditions = [
    eq(lessons.organizationId, context.organizationId),
    isNull(lessons.deletedAt),
  ];
  if (instructorFilter) conditions.push(eq(lessons.instructorId, instructorFilter) as never);
  if (requestedSchoolId) conditions.push(eq(lessons.schoolId, requestedSchoolId) as never);
  if (from) conditions.push(gte(lessons.startsAt, new Date(from)) as never);
  if (to) conditions.push(lte(lessons.startsAt, new Date(to)) as never);

  const rows = await getDb().select({
    id: lessons.id, studentId: lessons.studentId, studentName: students.fullName,
    studentCourseId: lessons.studentCourseId, lessonTypeId: lessons.lessonTypeId,
    lessonTypeName: lessons.lessonTypeNameSnapshot, courseName: lessons.courseNameSnapshot,
    lessonNumber: lessons.lessonNumber, courseTotal: lessons.courseTotalSnapshot,
    durationMinutes: lessons.durationMinutes, startsAt: lessons.startsAt, endsAt: lessons.endsAt,
    status: lessons.status, priceAmount: lessons.priceAmount, currency: lessons.currency, notes: lessons.notes,
    schoolId: lessons.schoolId,
    schoolName: sql<string | null>`coalesce(${schools.name}, ${lessons.schoolNameSnapshot})`,
    schoolColor: sql<string | null>`coalesce(${schools.color}, ${lessons.schoolColorSnapshot})`,
    rentAmount: lessons.rentAmount,
  }).from(lessons)
    .innerJoin(students, and(eq(students.id, lessons.studentId), eq(students.organizationId, context.organizationId)))
    .leftJoin(schools, and(eq(schools.id, lessons.schoolId), eq(schools.organizationId, lessons.organizationId)))
    .where(and(...conditions)).orderBy(asc(lessons.startsAt));
  return NextResponse.json({ lessons: rows }, { headers });
}

export async function POST(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (isMobileBearer) return error("Lessons in connected schools are created by school administrators", 403);
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  if (context.role === "instructor") return error("School lessons are managed in the Android app, not on the web", 403);

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }

  const requestedSchoolId = body.schoolId;
  if (typeof requestedSchoolId !== "string" || !UUID.test(requestedSchoolId)) {
    return error("Для створення заняття потрібен schoolId. Оновіть застосунок і виберіть школу/філію.", 400);
  }

  const requestedInstructorId = body.instructorId;
  if (requestedInstructorId !== undefined && requestedInstructorId !== null &&
      (typeof requestedInstructorId !== "string" || !UUID.test(requestedInstructorId))) {
    return error("Invalid instructor", 400);
  }

  const selectedInstructorId = typeof requestedInstructorId === "string"
    ? requestedInstructorId
    : context.instructorId;
  if (!selectedInstructorId) return error("Select an active instructor for this lesson", 400);
  const [selectedInstructor] = await getDb().select({ id: instructors.id }).from(instructors).where(and(
    eq(instructors.id, selectedInstructorId),
    eq(instructors.organizationId, context.organizationId),
    eq(instructors.isActive, true),
  )).limit(1);
  if (!selectedInstructor) return error("Instructor not found", 404);
  const instructorId = selectedInstructorId;
  const [selectedSchool] = await getDb().select({
    id: schools.id, name: schools.name, color: schools.color,
  }).from(schools).where(and(
    eq(schools.id, requestedSchoolId),
    eq(schools.organizationId, context.organizationId),
    eq(schools.isActive, true),
  )).limit(1);
  if (!selectedSchool) return error("Вибрана школа або філія не знайдена чи неактивна в цій організації.", 400);

  const studentId = body.studentId;
  const startsAt = body.startsAt;
  const endsAt = body.endsAt;
  const durationMinutes = body.durationMinutes;
  const lessonTypeName = body.lessonTypeName;
  if (typeof studentId !== "string" || !UUID.test(studentId) ||
      !validDate(startsAt) || !validDate(endsAt) || Date.parse(endsAt) <= Date.parse(startsAt) ||
      !Number.isInteger(durationMinutes) || Number(durationMinutes) < 1 || Number(durationMinutes) > 1440 ||
      Date.parse(endsAt) - Date.parse(startsAt) !== Number(durationMinutes) * 60_000 ||
      typeof lessonTypeName !== "string" || !lessonTypeName.trim() || lessonTypeName.trim().length > 160) {
    return error("Invalid lesson data", 400);
  }
  const db = getDb();
  const [student] = await db.select({ id: students.id }).from(students).where(and(
    eq(students.id, studentId), eq(students.organizationId, context.organizationId),
    isNull(students.deletedAt), eq(students.status, "active"),
  )).limit(1);
  if (!student) return error("Student not found", 404);

  let studentCourseId = typeof body.studentCourseId === "string" && UUID.test(body.studentCourseId) ? body.studentCourseId : null;
  const courseTemplateId = typeof body.courseTemplateId === "string" && UUID.test(body.courseTemplateId) ? body.courseTemplateId : null;
  if (body.courseTemplateId !== undefined && body.courseTemplateId !== null && !courseTemplateId) return error("Invalid course template", 400);
  if (studentCourseId && courseTemplateId) return error("Choose an existing course or a course template, not both", 400);
  if (body.studentCourseId !== undefined && body.studentCourseId !== null && !studentCourseId) return error("Invalid course", 400);
  let course: { id: string; nameSnapshot: string; totalLessons: number } | undefined;
  if (studentCourseId) {
    const [found] = await db.select({
      id: studentCourses.id, nameSnapshot: studentCourses.nameSnapshot,
      totalLessons: studentCourses.totalLessons,
    }).from(studentCourses).where(and(
      eq(studentCourses.id, studentCourseId), eq(studentCourses.organizationId, context.organizationId),
      eq(studentCourses.studentId, studentId), eq(studentCourses.instructorId, instructorId),
      eq(studentCourses.status, "active"),
    )).limit(1);
    if (!found) return error("Course not found", 404);
    course = found;
  }

  const lessonTypeId = typeof body.lessonTypeId === "string" && UUID.test(body.lessonTypeId) ? body.lessonTypeId : null;
  if (body.lessonTypeId !== undefined && body.lessonTypeId !== null && !lessonTypeId) return error("Invalid lesson type", 400);
  let typeName = lessonTypeName.trim();
  let catalogUnitPrice: string | null = null;
  if (lessonTypeId) {
    const [found] = await db.select({ name: lessonTypes.name, priceAmount: lessonTypes.priceAmount }).from(lessonTypes).where(and(
      eq(lessonTypes.id, lessonTypeId), eq(lessonTypes.organizationId, context.organizationId),
      eq(lessonTypes.isActive, true),
    )).limit(1);
    if (!found) return error("Lesson type not found", 404);
    typeName = found.name;
    catalogUnitPrice = found.priceAmount;
  }
  const status = typeof body.status === "string" && statuses.includes(body.status as typeof statuses[number]) ? body.status : "scheduled";
  const notes = typeof body.notes === "string" ? body.notes.slice(0, 4000) : null;
  // One-off catalog prices are per 60-minute learning unit. Course sessions
  // are covered by the package and must not carry a per-session charge.
  const suppliedPrice = typeof body.priceAmount === "number" && Number.isFinite(body.priceAmount) && body.priceAmount >= 0 ? body.priceAmount : null;
  const catalogUnitPriceNumber = catalogUnitPrice === null ? null : Number(catalogUnitPrice);
  const finalOneOffPrice = catalogUnitPriceNumber !== null && Number.isFinite(catalogUnitPriceNumber)
    ? Math.round(catalogUnitPriceNumber * Number(durationMinutes) / 60 * 100) / 100
    : suppliedPrice;
  const priceAmount = studentCourseId || finalOneOffPrice === null ? null : finalOneOffPrice.toFixed(2);
  const starts = new Date(startsAt);
  const ends = new Date(endsAt);
  const created = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${context.organizationId + ":" + instructorId}))`);
    // Enforce the selected instructor school assignment. Legacy profiles with no
    // assignments may bootstrap only to the organization active main school.
    const assignments = await tx.select({ schoolId: instructorSchoolAssignments.schoolId })
      .from(instructorSchoolAssignments).where(and(
        eq(instructorSchoolAssignments.organizationId, context.organizationId),
        eq(instructorSchoolAssignments.instructorId, instructorId),
      ));
    if (assignments.length > 0) {
      if (!assignments.some((item) => item.schoolId === selectedSchool.id)) {
        return { error: "Інструктор не має призначення до вибраної школи/філії.", status: 403 } as const;
      }
    } else {
      const [mainSchool] = await tx.select({ id: schools.id }).from(schools).where(and(
        eq(schools.organizationId, context.organizationId), eq(schools.isMain, true), eq(schools.isActive, true),
      )).limit(1);
      if (!mainSchool || mainSchool.id !== selectedSchool.id) {
        return { error: "Для цього інструктора ще не налаштовано доступ до філії. Спочатку призначте його до школи.", status: 403 } as const;
      }
      await tx.insert(instructorSchoolAssignments).values({
        organizationId: context.organizationId, instructorId, schoolId: mainSchool.id,
      }).onConflictDoNothing();
    }
    const now = new Date();
    const [blockedSlot] = await tx.select({ id: instructorCalendarProposals.id })
      .from(instructorCalendarProposals).where(and(
        eq(instructorCalendarProposals.organizationId, context.organizationId),
        eq(instructorCalendarProposals.instructorId, instructorId),
        eq(instructorCalendarProposals.status, "pending"),
        gt(instructorCalendarProposals.expiresAt, now),
        lt(instructorCalendarProposals.proposedStartsAt, ends),
        gt(instructorCalendarProposals.proposedEndsAt, starts),
      )).limit(1);
    if (blockedSlot) {
      return {
        error: "Цей час тимчасово недоступний. Інструктор запропонував перенесення іншого заняття.",
        status: 409,
      } as const;
    }

    const [overlappingLesson] = await tx.select({ id: lessons.id })
      .from(lessons).where(and(
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.instructorId, instructorId),
        isNull(lessons.deletedAt),
        inArray(lessons.status, ["scheduled", "needs_confirmation"]),
        lt(lessons.startsAt, ends),
        gt(lessons.endsAt, starts),
      )).limit(1);
    if (overlappingLesson) {
      return {
        error: "Інструктор уже має заняття в цей час. Оберіть інший проміжок.",
        status: 409,
      } as const;
    }

    // Weekly instructor hours are advisory: keep the lesson valid, but return
    // a warning so the calendar/client can surface an out-of-hours booking.
    const warnings: string[] = [];
    const [weeklySchedule] = await tx.select({
      id: weeklySchedules.id,
      timezone: weeklySchedules.timezone,
      slotStepMinutes: weeklySchedules.slotStepMinutes,
    }).from(weeklySchedules).where(and(
      eq(weeklySchedules.organizationId, context.organizationId),
      eq(weeklySchedules.instructorId, instructorId),
      eq(weeklySchedules.isActive, true),
    )).orderBy(desc(weeklySchedules.effectiveFrom)).limit(1);

    if (!weeklySchedule) {
      warnings.push("Для інструктора не налаштовано тижневий графік.");
    } else {
      const timezone = weeklySchedule.timezone || "Europe/Kyiv";
      const localStart = localDateTime(starts, timezone);
      const localEnd = localDateTime(ends, timezone);
      const intervals = await tx.select({
        dayOfWeek: scheduleIntervals.dayOfWeek,
        intervalType: scheduleIntervals.intervalType,
        startsAt: scheduleIntervals.startsAt,
        endsAt: scheduleIntervals.endsAt,
      }).from(scheduleIntervals).where(and(
        eq(scheduleIntervals.organizationId, context.organizationId),
        eq(scheduleIntervals.weeklyScheduleId, weeklySchedule.id),
      ));
      const work = intervals.filter((item) => item.dayOfWeek === localStart.dayOfWeek && item.intervalType === "work");
      const breaks = intervals.filter((item) => item.dayOfWeek === localStart.dayOfWeek && item.intervalType === "break");
      const withinWork = localStart.date === localEnd.date && work.some((item) =>
        localStart.time >= item.startsAt.slice(0, 5) && localEnd.time <= item.endsAt.slice(0, 5)
      );
      const overlapsBreak = breaks.some((item) =>
        localStart.time < item.endsAt.slice(0, 5) && localEnd.time > item.startsAt.slice(0, 5)
      );
      if (!withinWork) warnings.push("Заняття виходить за межі робочого часу інструктора.");
      if (overlapsBreak) warnings.push("Заняття перетинається з перервою інструктора.");
    }

    const [schoolSchedule] = await tx.select({
        id: organizationWeeklySchedules.id, timezone: organizationWeeklySchedules.timezone,
        slotStepMinutes: organizationWeeklySchedules.slotStepMinutes,
      }).from(organizationWeeklySchedules).where(and(
        eq(organizationWeeklySchedules.organizationId, context.organizationId),
        eq(organizationWeeklySchedules.schoolId, selectedSchool.id),
        eq(organizationWeeklySchedules.isActive, true),
      )).orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
      const timezone = schoolSchedule?.timezone || "Europe/Kyiv";
      const schoolStart = localDateTime(starts, timezone);
      const schoolEnd = localDateTime(ends, timezone);
      const configuredSteps = [weeklySchedule?.slotStepMinutes ?? 0, schoolSchedule?.slotStepMinutes ?? 0].filter(step => step > 0);
      const effectiveSlotStep = configuredSteps.length ? Math.max(...configuredSteps) : 0;
      if (effectiveSlotStep > 0 && Number(schoolStart.time.slice(3, 5)) % effectiveSlotStep !== 0) {
        return { error: `Початок заняття має відповідати кроку ${effectiveSlotStep} хвилин.`, status: 400 } as const;
      }
      const [dateOverride] = await tx.select({
        id: organizationScheduleOverrides.id,
        isWorkingDay: organizationScheduleOverrides.isWorkingDay,
      }).from(organizationScheduleOverrides).where(and(
        eq(organizationScheduleOverrides.organizationId, context.organizationId),
        eq(organizationScheduleOverrides.schoolId, selectedSchool.id),
        eq(organizationScheduleOverrides.overrideDate, schoolStart.date),
      )).limit(1);
      let schoolWork: { intervalType: string; startsAt: string; endsAt: string }[] = [];
      let schoolBreaks: { intervalType: string; startsAt: string; endsAt: string }[] = [];
      if (dateOverride) {
        if (dateOverride.isWorkingDay) {
          const overrideIntervals = await tx.select({
            intervalType: organizationScheduleOverrideIntervals.intervalType,
            startsAt: organizationScheduleOverrideIntervals.startsAt,
            endsAt: organizationScheduleOverrideIntervals.endsAt,
          }).from(organizationScheduleOverrideIntervals).where(and(
            eq(organizationScheduleOverrideIntervals.organizationId, context.organizationId),
            eq(organizationScheduleOverrideIntervals.scheduleOverrideId, dateOverride.id),
          ));
          schoolWork = overrideIntervals.filter(row => row.intervalType === "work");
          schoolBreaks = overrideIntervals.filter(row => row.intervalType === "break");
        } else {
          warnings.push("Мотошкола зачинена цього дня згідно з календарним винятком.");
        }
      } else if (schoolSchedule) {
        const schoolIntervals = await tx.select({
          dayOfWeek: organizationScheduleIntervals.dayOfWeek,
          intervalType: organizationScheduleIntervals.intervalType,
          startsAt: organizationScheduleIntervals.startsAt,
          endsAt: organizationScheduleIntervals.endsAt,
        }).from(organizationScheduleIntervals).where(and(
          eq(organizationScheduleIntervals.organizationId, context.organizationId),
          eq(organizationScheduleIntervals.weeklyScheduleId, schoolSchedule.id),
        ));
        schoolWork = schoolIntervals.filter(row => row.dayOfWeek === schoolStart.dayOfWeek && row.intervalType === "work");
        schoolBreaks = schoolIntervals.filter(row => row.dayOfWeek === schoolStart.dayOfWeek && row.intervalType === "break");
      } else {
        warnings.push("Для мотошколи не налаштовано графік роботи.");
      }
      if (!dateOverride || dateOverride.isWorkingDay) {
        const withinSchoolWork = schoolStart.date === schoolEnd.date && schoolWork.some(row =>
          schoolStart.time >= row.startsAt.slice(0, 5) && schoolEnd.time <= row.endsAt.slice(0, 5)
        );
        const overlapsSchoolBreak = schoolBreaks.some(row =>
          schoolStart.time < row.endsAt.slice(0, 5) && schoolEnd.time > row.startsAt.slice(0, 5)
        );
        if (!withinSchoolWork) warnings.push("Заняття виходить за межі робочого часу мотошколи.");
        if (overlapsSchoolBreak) warnings.push("Заняття перетинається з перервою мотошколи.");
      }
    if (courseTemplateId) {
      const [lockedStudent] = await tx.select({ id: students.id }).from(students).where(and(
        eq(students.id, studentId), eq(students.organizationId, context.organizationId),
        eq(students.status, "active"), isNull(students.deletedAt),
      )).limit(1).for("update");
      if (!lockedStudent) return { error: "Student not found", status: 404 } as const;

      const [existingCourse] = await tx.select({
        id: studentCourses.id, courseTemplateId: studentCourses.courseTemplateId, instructorId: studentCourses.instructorId,
        nameSnapshot: studentCourses.nameSnapshot, totalLessons: studentCourses.totalLessons,
      }).from(studentCourses).where(and(
        eq(studentCourses.organizationId, context.organizationId),
        eq(studentCourses.studentId, studentId),
        eq(studentCourses.status, "active"),
      )).limit(1).for("update");

      if (existingCourse) {
        if (existingCourse.courseTemplateId !== courseTemplateId || existingCourse.instructorId !== instructorId) {
          return { error: "Учень уже має інший активний курс. Спочатку завершіть або закрийте його.", status: 409 } as const;
        }
        studentCourseId = existingCourse.id;
        course = { id: existingCourse.id, nameSnapshot: existingCourse.nameSnapshot, totalLessons: existingCourse.totalLessons };
      } else {
        const [template] = await tx.select({
          id: courseTemplates.id, name: courseTemplates.name, totalLessons: courseTemplates.totalLessons,
          priceAmount: courseTemplates.priceAmount, currency: courseTemplates.currency,
        }).from(courseTemplates).where(and(
          eq(courseTemplates.id, courseTemplateId),
          eq(courseTemplates.organizationId, context.organizationId),
          eq(courseTemplates.isActive, true),
        )).limit(1);
        if (!template) return { error: "Course template not found", status: 404 } as const;

        const [createdCourse] = await tx.insert(studentCourses).values({
          organizationId: context.organizationId, studentId, instructorId,
          courseTemplateId: template.id, nameSnapshot: template.name,
          totalLessons: template.totalLessons, completedLessons: 0, paidLessons: 0,
          priceAmount: template.priceAmount, currency: template.currency,
          startedOn: starts.toISOString().slice(0, 10), status: "active",
        }).returning({
          id: studentCourses.id, nameSnapshot: studentCourses.nameSnapshot,
          totalLessons: studentCourses.totalLessons,
        });
        studentCourseId = createdCourse.id;
        course = createdCourse;
      }
    }

    if (course && studentCourseId) {
      const courseLessons = await tx.select({
        durationMinutes: lessons.durationMinutes,
        status: lessons.status,
      }).from(lessons).where(and(
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.studentCourseId, studentCourseId),
        isNull(lessons.deletedAt),
      ));
      const plannedUnits = Math.round(courseLessons
        .filter(item => !["cancelled", "no_show"].includes(item.status))
        .reduce((sum, item) => sum + Math.round(item.durationMinutes / 60 * 10) / 10, 0) * 10) / 10;
      const addedUnits = ["cancelled", "no_show"].includes(String(status)) ? 0 : Math.round(Number(durationMinutes) / 60 * 10) / 10;
      if (plannedUnits + addedUnits > course.totalLessons + 0.000001) {
        return { error: "Запланована тривалість занять перевищує залишок годин цього курсу.", status: 409 } as const;
      }
    }

    const [insertedLesson] = await tx.insert(lessons).values({
      organizationId: context.organizationId, instructorId, schoolId: selectedSchool.id,
      schoolNameSnapshot: selectedSchool.name, schoolColorSnapshot: selectedSchool.color,
      studentId, studentCourseId, lessonTypeId, lessonTypeNameSnapshot: typeName,
      courseNameSnapshot: course?.nameSnapshot ?? null,
      lessonNumber: course ? 1 : null,
      courseTotalSnapshot: course?.totalLessons ?? null,
      durationMinutes: Number(durationMinutes), startsAt: starts, endsAt: ends,
      status, notes, priceAmount,
    }).returning({ id: lessons.id });
    if (course && studentCourseId) {
      const courseSessions = await tx.select({ id: lessons.id, startsAt: lessons.startsAt })
        .from(lessons).where(and(
          eq(lessons.organizationId, context.organizationId),
          eq(lessons.studentCourseId, studentCourseId),
          isNull(lessons.deletedAt),
        ));
      const numbers = getChronologicalCourseLessonNumbers(courseSessions);
      for (const item of numbers) {
        await tx.update(lessons).set({ lessonNumber: item.lessonNumber, updatedAt: new Date() }).where(and(
          eq(lessons.id, item.id),
          eq(lessons.organizationId, context.organizationId),
        ));
      }
    } else if (!studentCourseId) {
      // The +N labels for standalone lessons are derived from the full chronological
      // sequence; bump sibling timestamps so incremental Android sync refreshes them.
      await tx.update(lessons).set({ updatedAt: new Date() }).where(and(
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.instructorId, instructorId),
        eq(lessons.studentId, studentId),
        isNull(lessons.studentCourseId),
        isNull(lessons.deletedAt),
      ));
    }
    const [lesson] = await tx.select({
      id: lessons.id, startsAt: lessons.startsAt, endsAt: lessons.endsAt,
      status: lessons.status, lessonNumber: lessons.lessonNumber,
    }).from(lessons).where(and(
      eq(lessons.id, insertedLesson.id),
      eq(lessons.organizationId, context.organizationId),
    )).limit(1);
    if (course && studentCourseId) {
      const updatedCourseLessons = await tx.select({
        durationMinutes: lessons.durationMinutes, status: lessons.status,
      }).from(lessons).where(and(
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.studentCourseId, studentCourseId),
        isNull(lessons.deletedAt),
      ));
      const completedUnits = Math.round(updatedCourseLessons
        .filter(item => item.status === "completed")
        .reduce((sum, item) => sum + Math.round(item.durationMinutes / 60 * 10) / 10, 0) * 10) / 10;
      await tx.update(studentCourses).set({
        status: completedUnits >= course.totalLessons ? "completed" : "active",
        updatedAt: new Date(),
      }).where(and(
        eq(studentCourses.id, studentCourseId),
        eq(studentCourses.organizationId, context.organizationId),
      ));
    }
    return { lesson, warnings };
  });
  if ("error" in created && typeof created.error === "string" && typeof created.status === "number") {
    return error(created.error, created.status);
  }
  return NextResponse.json({ lesson: created.lesson, warnings: created.warnings }, { status: 201, headers });
}
