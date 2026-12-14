import { NextResponse } from "next/server";
import { and, desc, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructorCalendarProposals, lessons, payments, studentCourses, weeklySchedules, scheduleIntervals, organizationWeeklySchedules, organizationScheduleIntervals, organizationScheduleOverrides, organizationScheduleOverrideIntervals, schools, instructorSchoolAssignments, instructors, organizationMembers, lessonTimeChangeNotifications } from "@/lib/db/schema";
import { getChronologicalCourseLessonNumbers } from "@/lib/course-lesson-numbering";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = ["scheduled", "completed", "cancelled", "no_show", "needs_confirmation"] as const;
function error(message: string, status: number) { return NextResponse.json({ error: message }, { status, headers }); }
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
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
async function authorizedContext(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return { response: error("Unauthorized", 401) } as const;
  if (context.role === "instructor" && !context.instructorId) return { response: error("Active instructor profile required", 403) } as const;
  return { context } as const;
}
type RouteContext = { params: Promise<{ lessonId: string }> };

export async function PATCH(request: Request, routeContext: RouteContext) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (!isMobileBearer && !sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await authorizedContext(request);
  if ("response" in auth) return auth.response;
  if (!isMobileBearer && auth.context.role === "instructor") {
    return error("Assigned school lessons are managed in the Android app", 403);
  }
  const { lessonId } = await routeContext.params;
  if (!UUID.test(lessonId)) return error("Lesson not found", 404);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  if (body.instructorId !== undefined && (typeof body.instructorId !== "string" || !UUID.test(body.instructorId))) {
    return error("Invalid instructor", 400);
  }
  if (auth.context.role === "instructor" && body.instructorId !== undefined && body.instructorId !== auth.context.instructorId) {
    return error("Інструктор може змінювати лише власні заняття.", 403);
  }
  const instructorId = auth.context.role === "instructor"
    ? auth.context.instructorId
    : (typeof body.instructorId === "string" ? body.instructorId : auth.context.instructorId);
  if (!instructorId) return error("Instructor selection required", 400);

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (body.schoolId !== undefined) {
    if (typeof body.schoolId !== "string" || !UUID.test(body.schoolId)) {
      return error("Для зміни школи/філії передайте коректний schoolId.", 400);
    }
    const [selectedSchool] = await getDb().select({
      id: schools.id, name: schools.name, color: schools.color,
    }).from(schools).where(and(
      eq(schools.id, body.schoolId),
      eq(schools.organizationId, auth.context.organizationId),
      eq(schools.isActive, true),
    )).limit(1);
    if (!selectedSchool) return error("Вибрана школа або філія не знайдена чи неактивна в цій організації.", 400);
    patch.schoolId = selectedSchool.id;
    patch.schoolNameSnapshot = selectedSchool.name;
    patch.schoolColorSnapshot = selectedSchool.color;
  }
  if (body.startsAt !== undefined || body.endsAt !== undefined) {
    if (typeof body.startsAt !== "string" || typeof body.endsAt !== "string" ||
        !Number.isFinite(Date.parse(body.startsAt)) || !Number.isFinite(Date.parse(body.endsAt)) ||
        Date.parse(body.endsAt) <= Date.parse(body.startsAt)) return error("Invalid lesson time", 400);
    patch.startsAt = new Date(body.startsAt);
    patch.endsAt = new Date(body.endsAt);
  }
  if (body.durationMinutes !== undefined) {
    if (!Number.isInteger(body.durationMinutes) || Number(body.durationMinutes) < 1 || Number(body.durationMinutes) > 1440) return error("Invalid duration", 400);
    patch.durationMinutes = body.durationMinutes;
  }
  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !statuses.includes(body.status as typeof statuses[number])) return error("Invalid status", 400);
    // Mobile instructors and web instructors may record attendance outcomes only.
    // Owners/admins retain the full status controls in the web schedule.
    if ((isMobileBearer || auth.context.role === "instructor") &&
        body.status !== "completed" && body.status !== "no_show") {
      return error("Інструктор може встановити лише статус «Проведено» або «Неявка».", 403);
    }
    patch.status = body.status;
  }
  if (body.notes !== undefined) {
    if (body.notes !== null && typeof body.notes !== "string") return error("Invalid notes", 400);
    patch.notes = typeof body.notes === "string" ? body.notes.slice(0, 4000) : null;
  }
  if (body.paymentReceived !== undefined && typeof body.paymentReceived !== "boolean") return error("Invalid payment status", 400);
  const paymentChange = typeof body.paymentReceived === "boolean" ? body.paymentReceived : undefined;
  if (Object.keys(patch).length === 1 && paymentChange === undefined) return error("No supported changes provided", 400);

  const db = getDb();
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${auth.context.organizationId + ":" + instructorId}))`);
    const [current] = await tx.select({
      id: lessons.id, startsAt: lessons.startsAt, endsAt: lessons.endsAt,
      status: lessons.status, durationMinutes: lessons.durationMinutes, studentCourseId: lessons.studentCourseId,
      studentId: lessons.studentId, schoolId: lessons.schoolId,
    }).from(lessons).where(and(
      eq(lessons.id, lessonId), eq(lessons.organizationId, auth.context.organizationId),
      eq(lessons.instructorId, instructorId), isNull(lessons.deletedAt),
    )).limit(1);
    if (!current) return { missing: true as const };
    if (paymentChange !== undefined && !["scheduled", "completed"].includes(current.status)) {
      return { conflict: "Оплату можна змінювати лише для запланованого або проведеного заняття." };
    }
    if (paymentChange !== undefined) {
      const paidRows = await tx.select({ id: payments.id }).from(payments).where(and(
        eq(payments.organizationId, auth.context.organizationId),
        eq(payments.lessonId, lessonId),
        eq(payments.status, "paid"),
      ));
      if (paymentChange && paidRows.length === 0) {
        await tx.insert(payments).values({
          organizationId: auth.context.organizationId, studentId: current.studentId,
          lessonId, status: "paid", paidAt: new Date(),
        });
      } else if (!paymentChange && paidRows.length > 0) {
        await tx.update(payments).set({ status: "cancelled" }).where(and(
          eq(payments.organizationId, auth.context.organizationId),
          eq(payments.lessonId, lessonId), eq(payments.status, "paid"),
        ));
      }
    }
    if (!current.schoolId && patch.schoolId === undefined && Object.keys(patch).length > 1) {
      return { conflict: "Для цього legacy-заняття потрібно вибрати школу/філію перед збереженням." };
    }
    const targetSchoolId = typeof patch.schoolId === "string" ? patch.schoolId : current.schoolId;
    if (targetSchoolId) {
      const assignments = await tx.select({ schoolId: instructorSchoolAssignments.schoolId })
        .from(instructorSchoolAssignments).where(and(
          eq(instructorSchoolAssignments.organizationId, auth.context.organizationId),
          eq(instructorSchoolAssignments.instructorId, instructorId),
        ));
      if (assignments.length > 0) {
        if (!assignments.some((item) => item.schoolId === targetSchoolId)) {
          return { forbidden: "Інструктор не має призначення до вибраної школи/філії." };
        }
      } else {
        const [mainSchool] = await tx.select({ id: schools.id }).from(schools).where(and(
          eq(schools.organizationId, auth.context.organizationId), eq(schools.isMain, true), eq(schools.isActive, true),
        )).limit(1);
        if (!mainSchool || mainSchool.id !== targetSchoolId) {
          return { forbidden: "Для цього інструктора ще не налаштовано доступ до філії. Спочатку призначте його до школи." };
        }
        await tx.insert(instructorSchoolAssignments).values({
          organizationId: auth.context.organizationId, instructorId, schoolId: mainSchool.id,
        }).onConflictDoNothing();
      }
    }

    const changesTime = patch.startsAt !== undefined || patch.endsAt !== undefined || patch.durationMinutes !== undefined;
    const nextStartsAt = patch.startsAt instanceof Date ? patch.startsAt : current.startsAt;
    const nextEndsAt = patch.endsAt instanceof Date ? patch.endsAt : patch.durationMinutes !== undefined
      ? new Date(nextStartsAt.getTime() + Number(patch.durationMinutes) * 60_000)
      : current.endsAt;
    const timeActuallyChanged = nextStartsAt.getTime() !== current.startsAt.getTime() ||
      nextEndsAt.getTime() !== current.endsAt.getTime();
    const intervalMinutes = (nextEndsAt.getTime() - nextStartsAt.getTime()) / 60_000;
    if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 1440 ||
        (patch.durationMinutes !== undefined && Number(patch.durationMinutes) !== intervalMinutes)) {
      return { conflict: "Тривалість у хвилинах має відповідати проміжку між початком і завершенням заняття." };
    }
    // Keep the persisted duration and calendar interval in sync. Learning units
    // are derived from durationMinutes / 60 everywhere else in the application.
    patch.startsAt = nextStartsAt;
    patch.endsAt = nextEndsAt;
    patch.durationMinutes = intervalMinutes;
    if (changesTime && ["scheduled", "needs_confirmation"].includes(current.status)) {
      const now = new Date();
      const [blockedSlot] = await tx.select({ id: instructorCalendarProposals.id })
        .from(instructorCalendarProposals).where(and(
          eq(instructorCalendarProposals.organizationId, auth.context.organizationId),
          eq(instructorCalendarProposals.instructorId, instructorId),
          eq(instructorCalendarProposals.status, "pending"),
          gt(instructorCalendarProposals.expiresAt, now),
          lt(instructorCalendarProposals.proposedStartsAt, nextEndsAt),
          gt(instructorCalendarProposals.proposedEndsAt, nextStartsAt),
        )).limit(1);
      if (blockedSlot) return { conflict: "Цей час тимчасово недоступний: він зарезервований пропозицією перенесення." };
      const [overlap] = await tx.select({ id: lessons.id }).from(lessons).where(and(
        eq(lessons.organizationId, auth.context.organizationId),
        eq(lessons.instructorId, instructorId),
        isNull(lessons.deletedAt),
        inArray(lessons.status, ["scheduled", "needs_confirmation"]),
        sql`${lessons.id} <> ${lessonId}`,
        lt(lessons.startsAt, nextEndsAt),
        gt(lessons.endsAt, nextStartsAt),
      )).limit(1);
      if (overlap) return { conflict: "Інструктор уже має інше заняття в цей час. Оберіть інший проміжок." };
    }

    const warnings: string[] = [];
    if (changesTime) {
      const [weeklySchedule] = await tx.select({
        id: weeklySchedules.id, timezone: weeklySchedules.timezone, slotStepMinutes: weeklySchedules.slotStepMinutes,
      }).from(weeklySchedules).where(and(
        eq(weeklySchedules.organizationId, auth.context.organizationId),
        eq(weeklySchedules.instructorId, instructorId),
        eq(weeklySchedules.isActive, true),
      )).orderBy(desc(weeklySchedules.effectiveFrom)).limit(1);
      if (!weeklySchedule) {
        warnings.push("Для інструктора не налаштовано тижневий графік.");
      } else {
        const localStart = localDateTime(nextStartsAt, weeklySchedule.timezone || "Europe/Kyiv");
        const localEnd = localDateTime(nextEndsAt, weeklySchedule.timezone || "Europe/Kyiv");
        const intervals = await tx.select({
          dayOfWeek: scheduleIntervals.dayOfWeek, intervalType: scheduleIntervals.intervalType,
          startsAt: scheduleIntervals.startsAt, endsAt: scheduleIntervals.endsAt,
        }).from(scheduleIntervals).where(and(
          eq(scheduleIntervals.organizationId, auth.context.organizationId),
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
          id: organizationWeeklySchedules.id, timezone: organizationWeeklySchedules.timezone, slotStepMinutes: organizationWeeklySchedules.slotStepMinutes,
        }).from(organizationWeeklySchedules).where(and(
          eq(organizationWeeklySchedules.organizationId, auth.context.organizationId),
          eq(organizationWeeklySchedules.schoolId, targetSchoolId as string),
          eq(organizationWeeklySchedules.isActive, true),
        )).orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
        const timezone = schoolSchedule?.timezone || "Europe/Kyiv";
        const schoolStart = localDateTime(nextStartsAt, timezone);
        const schoolEnd = localDateTime(nextEndsAt, timezone);
        const configuredSteps = [weeklySchedule?.slotStepMinutes ?? 0, schoolSchedule?.slotStepMinutes ?? 0].filter(step => step > 0);
        const effectiveSlotStep = configuredSteps.length ? Math.max(...configuredSteps) : 0;
        if (effectiveSlotStep > 0 && Number(schoolStart.time.slice(3, 5)) % effectiveSlotStep !== 0) {
          return { conflict: `Початок заняття має відповідати кроку ${effectiveSlotStep} хвилин.` };
        }
        const [dateOverride] = await tx.select({
          id: organizationScheduleOverrides.id,
          isWorkingDay: organizationScheduleOverrides.isWorkingDay,
        }).from(organizationScheduleOverrides).where(and(
          eq(organizationScheduleOverrides.organizationId, auth.context.organizationId),
          eq(organizationScheduleOverrides.schoolId, targetSchoolId as string),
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
              eq(organizationScheduleOverrideIntervals.organizationId, auth.context.organizationId),
              eq(organizationScheduleOverrideIntervals.scheduleOverrideId, dateOverride.id),
            ));
            schoolWork = overrideIntervals.filter(row => row.intervalType === "work");
            schoolBreaks = overrideIntervals.filter(row => row.intervalType === "break");
          } else {
            warnings.push("Філія зачинена цього дня згідно з календарним винятком.");
          }
        } else if (schoolSchedule) {
          const schoolIntervals = await tx.select({
            dayOfWeek: organizationScheduleIntervals.dayOfWeek,
            intervalType: organizationScheduleIntervals.intervalType,
            startsAt: organizationScheduleIntervals.startsAt,
            endsAt: organizationScheduleIntervals.endsAt,
          }).from(organizationScheduleIntervals).where(and(
            eq(organizationScheduleIntervals.organizationId, auth.context.organizationId),
            eq(organizationScheduleIntervals.weeklyScheduleId, schoolSchedule.id),
          ));
          schoolWork = schoolIntervals.filter(row => row.dayOfWeek === schoolStart.dayOfWeek && row.intervalType === "work");
          schoolBreaks = schoolIntervals.filter(row => row.dayOfWeek === schoolStart.dayOfWeek && row.intervalType === "break");
        } else {
          warnings.push("Для цієї філії не налаштовано графік роботи.");
        }
        if (!dateOverride || dateOverride.isWorkingDay) {
          const withinSchoolWork = schoolStart.date === schoolEnd.date && schoolWork.some(row =>
            schoolStart.time >= row.startsAt.slice(0, 5) && schoolEnd.time <= row.endsAt.slice(0, 5)
          );
          const overlapsSchoolBreak = schoolBreaks.some(row =>
            schoolStart.time < row.endsAt.slice(0, 5) && schoolEnd.time > row.startsAt.slice(0, 5)
          );
          if (!withinSchoolWork) warnings.push("Заняття виходить за межі робочого часу філії.");
          if (overlapsSchoolBreak) warnings.push("Заняття перетинається з перервою філії.");
        }
    }

    if (current.studentCourseId && (changesTime || patch.status !== undefined)) {
      const [course] = await tx.select({
        id: studentCourses.id, totalLessons: studentCourses.totalLessons,
        isClosed: studentCourses.isClosed, status: studentCourses.status,
      }).from(studentCourses).where(and(
        eq(studentCourses.id, current.studentCourseId),
        eq(studentCourses.organizationId, auth.context.organizationId),
      )).limit(1);
      if (course && ["active", "completed"].includes(course.status)) {
        const courseLessons = await tx.select({
          id: lessons.id, durationMinutes: lessons.durationMinutes, status: lessons.status,
        }).from(lessons).where(and(
          eq(lessons.organizationId, auth.context.organizationId),
          eq(lessons.studentCourseId, current.studentCourseId),
          isNull(lessons.deletedAt),
        ));
        const nextStatus = typeof patch.status === "string" ? patch.status : current.status;
        const plannedUnits = Math.round(courseLessons.reduce((sum, item) => {
          const status = item.id === lessonId ? nextStatus : item.status;
          const minutes = item.id === lessonId ? intervalMinutes : item.durationMinutes;
          return sum + (["cancelled", "no_show"].includes(status) ? 0 : Math.round(minutes / 60 * 10) / 10);
        }, 0) * 10) / 10;
        if (plannedUnits > course.totalLessons + 0.000001) {
          return { conflict: "Запланована тривалість занять перевищує залишок навчальних одиниць курсу." };
        }
      }
    }

    const [lesson] = await tx.update(lessons).set(patch).where(and(
      eq(lessons.id, lessonId), eq(lessons.organizationId, auth.context.organizationId),
      eq(lessons.instructorId, instructorId), isNull(lessons.deletedAt),
    )).returning({ id: lessons.id, startsAt: lessons.startsAt, endsAt: lessons.endsAt, status: lessons.status, durationMinutes: lessons.durationMinutes, notes: lessons.notes, lessonNumber: lessons.lessonNumber });
    if (lesson && timeActuallyChanged) {
      let recipientUserIds: string[] = [];
      if (auth.context.role === "instructor") {
        const admins = await tx.select({ userId: organizationMembers.userId })
          .from(organizationMembers).where(and(
            eq(organizationMembers.organizationId, auth.context.organizationId),
            eq(organizationMembers.status, "active"),
            inArray(organizationMembers.role, ["owner", "admin"]),
          ));
        // Notify every active owner/admin, including the author when the
        // same account also has an instructor profile in this organization.
        recipientUserIds = admins.map(row => row.userId).filter((userId, index, ids) => ids.indexOf(userId) === index);
      } else {
        const [instructor] = await tx.select({ userId: instructors.userId }).from(instructors).where(and(
          eq(instructors.organizationId, auth.context.organizationId),
          eq(instructors.id, instructorId),
        )).limit(1);
        if (instructor?.userId && instructor.userId !== auth.context.userId) recipientUserIds = [instructor.userId];
      }
      if (recipientUserIds.length > 0) {
        await tx.insert(lessonTimeChangeNotifications).values(recipientUserIds.map(recipientUserId => ({
          organizationId: auth.context.organizationId,
          lessonId,
          instructorId,
          studentId: current.studentId,
          recipientUserId,
          changedByUserId: auth.context.userId,
          changedByRole: auth.context.role,
          previousStartsAt: current.startsAt,
          previousEndsAt: current.endsAt,
          newStartsAt: nextStartsAt,
          newEndsAt: nextEndsAt,
        })));
      }
    }
    let responseLesson = lesson;
    if (lesson && current.studentCourseId && changesTime) {
      const courseSessions = await tx.select({ id: lessons.id, startsAt: lessons.startsAt })
        .from(lessons).where(and(
          eq(lessons.organizationId, auth.context.organizationId),
          eq(lessons.studentCourseId, current.studentCourseId),
          isNull(lessons.deletedAt),
        ));
      const numbers = getChronologicalCourseLessonNumbers(courseSessions);
      for (const item of numbers) {
        await tx.update(lessons).set({ lessonNumber: item.lessonNumber, updatedAt: new Date() }).where(and(
          eq(lessons.id, item.id),
          eq(lessons.organizationId, auth.context.organizationId),
        ));
      }
      const [renumbered] = await tx.select({ lessonNumber: lessons.lessonNumber })
        .from(lessons).where(and(
          eq(lessons.id, lessonId),
          eq(lessons.organizationId, auth.context.organizationId),
        )).limit(1);
      responseLesson = { ...lesson, lessonNumber: renumbered?.lessonNumber ?? null };
    }
    if (lesson && !current.studentCourseId && (changesTime || patch.status !== undefined)) {
      await tx.update(lessons).set({ updatedAt: new Date() }).where(and(
        eq(lessons.organizationId, auth.context.organizationId),
        eq(lessons.instructorId, instructorId),
        eq(lessons.studentId, current.studentId),
        isNull(lessons.studentCourseId),
        isNull(lessons.deletedAt),
      ));
    }
    if (lesson && current.studentCourseId) {
      const [course] = await tx.select({
        id: studentCourses.id, totalLessons: studentCourses.totalLessons,
        isClosed: studentCourses.isClosed, status: studentCourses.status,
      }).from(studentCourses).where(and(
        eq(studentCourses.id, current.studentCourseId),
        eq(studentCourses.organizationId, auth.context.organizationId),
      )).limit(1);
      if (course && ["active", "completed"].includes(course.status)) {
        const courseLessons = await tx.select({
          durationMinutes: lessons.durationMinutes, status: lessons.status,
        }).from(lessons).where(and(
          eq(lessons.organizationId, auth.context.organizationId),
          eq(lessons.studentCourseId, current.studentCourseId),
          isNull(lessons.deletedAt),
        ));
        const completedUnits = Math.round(courseLessons
          .filter(item => item.status === "completed")
          .reduce((sum, item) => sum + Math.round(item.durationMinutes / 60 * 10) / 10, 0) * 10) / 10;
        await tx.update(studentCourses).set({
          status: course.isClosed || completedUnits >= course.totalLessons ? "completed" : "active",
          updatedAt: new Date(),
        }).where(and(
          eq(studentCourses.id, current.studentCourseId),
          eq(studentCourses.organizationId, auth.context.organizationId),
        ));
      }
    }
    const paymentRows = await tx.select({ id: payments.id }).from(payments).where(and(
      eq(payments.organizationId, auth.context.organizationId),
      eq(payments.lessonId, lessonId), eq(payments.status, "paid"),
    ));
    return responseLesson ? { lesson: responseLesson, warnings, paymentReceived: paymentRows.length > 0 } : { missing: true as const };
  });
  if ("missing" in result) return error("Lesson not found", 404);
  if ("forbidden" in result && typeof result.forbidden === "string") return error(result.forbidden, 403);
  if ("conflict" in result && typeof result.conflict === "string") return error(result.conflict, 409);
  return NextResponse.json({ lesson: result.lesson, warnings: result.warnings, paymentReceived: result.paymentReceived }, { headers });
}

export async function DELETE(request: Request, routeContext: RouteContext) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (isMobileBearer) return error("Connected-school lessons are cancelled by school administrators", 403);
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await authorizedContext(request);
  if ("response" in auth) return auth.response;
  if (auth.context.role === "instructor") {
    return error("Assigned school lessons are managed in the Android app", 403);
  }
  const instructorId = auth.context.instructorId;
  if (!instructorId) return error("Active instructor profile required", 403);
  const { lessonId } = await routeContext.params;
  if (!UUID.test(lessonId)) return error("Lesson not found", 404);
  const now = new Date();
  const db = getDb();
  const deleted = await db.transaction(async (tx) => {
    const [current] = await tx.select({ schoolId: lessons.schoolId, studentCourseId: lessons.studentCourseId }).from(lessons).where(and(
      eq(lessons.id, lessonId), eq(lessons.organizationId, auth.context.organizationId),
      eq(lessons.instructorId, instructorId), isNull(lessons.deletedAt),
    )).limit(1);
    if (!current) return null;
    if (current.schoolId) {
      const assignments = await tx.select({ schoolId: instructorSchoolAssignments.schoolId })
        .from(instructorSchoolAssignments).where(and(
          eq(instructorSchoolAssignments.organizationId, auth.context.organizationId),
          eq(instructorSchoolAssignments.instructorId, instructorId),
        ));
      if (assignments.length > 0) {
        if (!assignments.some((item) => item.schoolId === current.schoolId)) return { forbidden: true as const };
      } else {
        const [mainSchool] = await tx.select({ id: schools.id }).from(schools).where(and(
          eq(schools.organizationId, auth.context.organizationId), eq(schools.isMain, true), eq(schools.isActive, true),
        )).limit(1);
        if (!mainSchool || mainSchool.id !== current.schoolId) return { forbidden: true as const };
        await tx.insert(instructorSchoolAssignments).values({
          organizationId: auth.context.organizationId, instructorId, schoolId: mainSchool.id,
        }).onConflictDoNothing();
      }
    }
    const [lesson] = await tx.update(lessons).set({
      deletedAt: now, status: "cancelled", updatedAt: now,
    }).where(and(
      eq(lessons.id, lessonId), eq(lessons.organizationId, auth.context.organizationId),
      eq(lessons.instructorId, instructorId), isNull(lessons.deletedAt),
    )).returning({ id: lessons.id, studentCourseId: lessons.studentCourseId, studentId: lessons.studentId });
    if (!lesson) return null;
    if (lesson.studentCourseId) {
      const courseSessions = await tx.select({ id: lessons.id, startsAt: lessons.startsAt })
        .from(lessons).where(and(
          eq(lessons.organizationId, auth.context.organizationId),
          eq(lessons.studentCourseId, lesson.studentCourseId),
          isNull(lessons.deletedAt),
        ));
      const numbers = getChronologicalCourseLessonNumbers(courseSessions);
      for (const item of numbers) {
        await tx.update(lessons).set({ lessonNumber: item.lessonNumber, updatedAt: new Date() }).where(and(
          eq(lessons.id, item.id),
          eq(lessons.organizationId, auth.context.organizationId),
        ));
      }
      const [course] = await tx.select({
        id: studentCourses.id, totalLessons: studentCourses.totalLessons,
        isClosed: studentCourses.isClosed, status: studentCourses.status,
      }).from(studentCourses).where(and(
        eq(studentCourses.id, lesson.studentCourseId),
        eq(studentCourses.organizationId, auth.context.organizationId),
      )).limit(1);
      if (course && ["active", "completed"].includes(course.status)) {
        const courseLessons = await tx.select({
          durationMinutes: lessons.durationMinutes, status: lessons.status,
        }).from(lessons).where(and(
          eq(lessons.organizationId, auth.context.organizationId),
          eq(lessons.studentCourseId, lesson.studentCourseId),
          isNull(lessons.deletedAt),
        ));
        const completedUnits = Math.round(courseLessons
          .filter(item => item.status === "completed")
          .reduce((sum, item) => sum + Math.round(item.durationMinutes / 60 * 10) / 10, 0) * 10) / 10;
        await tx.update(studentCourses).set({
          status: course.isClosed || completedUnits >= course.totalLessons ? "completed" : "active",
          updatedAt: now,
        }).where(and(eq(studentCourses.id, course.id), eq(studentCourses.organizationId, auth.context.organizationId)));
      }
    } else {
      await tx.update(lessons).set({ updatedAt: now }).where(and(
        eq(lessons.organizationId, auth.context.organizationId),
        eq(lessons.instructorId, instructorId),
        eq(lessons.studentId, lesson.studentId),
        isNull(lessons.studentCourseId),
        isNull(lessons.deletedAt),
      ));
    }
    return lesson;
  });
  if (deleted && "forbidden" in deleted) return error("Інструктор не має призначення до школи/філії цього заняття.", 403);
  if (!deleted) return error("Lesson not found", 404);
  return NextResponse.json({ deleted: true, lessonId: deleted.id }, { headers });
}
