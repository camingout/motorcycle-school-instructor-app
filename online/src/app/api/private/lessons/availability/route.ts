import { and, desc, eq, gt, inArray, isNull, lt, lte, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import {
  weeklySchedules, scheduleIntervals, scheduleOverrides, scheduleOverrideIntervals,
  organizationWeeklySchedules, organizationScheduleIntervals, organizationScheduleOverrides,
  organizationScheduleOverrideIntervals, instructors, lessons, schools, instructorSchoolAssignments,
} from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Interval = { startsAt: string; endsAt: string };

function subtractBreaks(rows: { intervalType: string; startsAt: string; endsAt: string }[]): Interval[] {
  let work = rows.filter(row => row.intervalType === "work").map(row => ({ startsAt: row.startsAt.slice(0,5), endsAt: row.endsAt.slice(0,5) }));
  for (const pause of rows.filter(row => row.intervalType === "break")) {
    const start = pause.startsAt.slice(0,5), end = pause.endsAt.slice(0,5);
    work = work.flatMap(item => {
      if (end <= item.startsAt || start >= item.endsAt) return [item];
      const pieces: Interval[] = [];
      if (start > item.startsAt) pieces.push({ startsAt: item.startsAt, endsAt: start });
      if (end < item.endsAt) pieces.push({ startsAt: end, endsAt: item.endsAt });
      return pieces;
    });
  }
  return work;
}
function intersect(a: Interval[], b: Interval[]): Interval[] {
  return a.flatMap(left => b.flatMap(right => {
    const startsAt = left.startsAt > right.startsAt ? left.startsAt : right.startsAt;
    const endsAt = left.endsAt < right.endsAt ? left.endsAt : right.endsAt;
    return startsAt < endsAt ? [{ startsAt, endsAt }] : [];
  }));
}

export async function GET(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  const context = await getRequestOrganizationContext(request);
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  if (context.role === "instructor" && !isMobileBearer) {
    return NextResponse.json({ error: "Instructor availability is available in the Android app", }, { status: 403, headers });
  }
  const url = new URL(request.url);
  const date = url.searchParams.get("date");
  const schoolId = url.searchParams.get("schoolId");
  if (!date || !DATE.test(date) || new Date(date + "T00:00:00Z").toISOString().slice(0,10) !== date) {
    return NextResponse.json({ error: "Valid date is required" }, { status: 400, headers });
  }
  if (schoolId && !UUID.test(schoolId)) return NextResponse.json({ error: "Invalid schoolId" }, { status: 400, headers });
  const db = getDb();
  if (schoolId) {
    const [school] = await db.select({ id: schools.id }).from(schools).where(and(
      eq(schools.id, schoolId), eq(schools.organizationId, context.organizationId), eq(schools.isActive, true),
    )).limit(1);
    if (!school) return NextResponse.json({ error: "School not found" }, { status: 404, headers });
    if (context.role === "instructor" && context.instructorId) {
      const assignments = await db.select({ schoolId: instructorSchoolAssignments.schoolId }).from(instructorSchoolAssignments).where(and(
        eq(instructorSchoolAssignments.organizationId, context.organizationId), eq(instructorSchoolAssignments.instructorId, context.instructorId),
      ));
      if (assignments.length && !assignments.some(item => item.schoolId === schoolId)) return NextResponse.json({ error: "Instructor is not assigned to this school" }, { status: 403, headers });
      if (!assignments.length) {
        const [mainSchool] = await db.select({ id: schools.id }).from(schools).where(and(
          eq(schools.organizationId, context.organizationId), eq(schools.isMain, true), eq(schools.isActive, true),
        )).limit(1);
        if (!mainSchool || mainSchool.id !== schoolId) return NextResponse.json({ error: "Instructor is not assigned to this school" }, { status: 403, headers });
      }
    }
  }
  const requestedInstructorId = url.searchParams.get("instructorId");
  let instructorId = context.instructorId;
  if (requestedInstructorId) {
    if (context.role === "instructor" && requestedInstructorId !== context.instructorId) {
      return NextResponse.json({ error: "Cannot access another instructor" }, { status: 403, headers });
    }
    if (context.role !== "instructor") {
      const [selected] = await db.select({ id: instructors.id }).from(instructors).where(and(
        eq(instructors.id, requestedInstructorId), eq(instructors.organizationId, context.organizationId), eq(instructors.isActive, true),
      )).limit(1);
      if (!selected) return NextResponse.json({ error: "Instructor not found" }, { status: 404, headers });
      instructorId = selected.id;
    }
  }
  // Scope occupancy to the authenticated school, independent of selected instructor.
  // A wide UTC window includes lessons crossing the local date boundary.
  const dayAnchor = new Date(date + "T00:00:00Z");
  const occupancyFrom = new Date(dayAnchor.getTime() - 24 * 60 * 60 * 1000);
  const occupancyTo = new Date(dayAnchor.getTime() + 48 * 60 * 60 * 1000);
  const schoolLessons = await db.select({
    studentId: lessons.studentId,
    startsAt: lessons.startsAt,
    endsAt: lessons.endsAt,
  }).from(lessons).where(and(
    eq(lessons.organizationId, context.organizationId),
    isNull(lessons.deletedAt),
    ...(schoolId ? [eq(lessons.schoolId, schoolId)] : []),
    ne(lessons.status, "cancelled"),
    lt(lessons.startsAt, occupancyTo),
    gt(lessons.endsAt, occupancyFrom),
  ));

  const instructorLessons = instructorId ? await db.select({
    startsAt: lessons.startsAt,
    endsAt: lessons.endsAt,
    status: lessons.status,
  }).from(lessons).where(and(
    eq(lessons.organizationId, context.organizationId),
    eq(lessons.instructorId, instructorId),
    isNull(lessons.deletedAt),
    inArray(lessons.status, ["scheduled", "needs_confirmation"]),
    lt(lessons.startsAt, occupancyTo),
    gt(lessons.endsAt, occupancyFrom),
  )) : [];

  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  const constraints: Interval[][] = [];
  const breakIntervals: Interval[] = [];
  let schoolWorkingIntervals: Interval[] | null = null;

  if (instructorId) {
    const [schedule] = await db.select({ id: weeklySchedules.id }).from(weeklySchedules).where(and(
      eq(weeklySchedules.organizationId, context.organizationId),
      eq(weeklySchedules.instructorId, instructorId),
      eq(weeklySchedules.isActive, true),
      lte(weeklySchedules.effectiveFrom, date),
    )).orderBy(desc(weeklySchedules.effectiveFrom)).limit(1);
    if (schedule) {
      const [override] = await db.select({ id: scheduleOverrides.id, isWorkingDay: scheduleOverrides.isWorkingDay })
        .from(scheduleOverrides).where(and(
          eq(scheduleOverrides.organizationId, context.organizationId),
          eq(scheduleOverrides.instructorId, instructorId),
          eq(scheduleOverrides.overrideDate, date),
        )).limit(1);
      if (override) {
        if (!override.isWorkingDay) constraints.push([]);
        else {
          const rows = await db.select({ intervalType: scheduleOverrideIntervals.intervalType, startsAt: scheduleOverrideIntervals.startsAt, endsAt: scheduleOverrideIntervals.endsAt })
            .from(scheduleOverrideIntervals).where(and(
              eq(scheduleOverrideIntervals.organizationId, context.organizationId),
              eq(scheduleOverrideIntervals.scheduleOverrideId, override.id),
            ));
          
          breakIntervals.push(...rows.filter(row => row.intervalType === "break").map(row => ({ startsAt: row.startsAt.slice(0,5), endsAt: row.endsAt.slice(0,5) })));
          constraints.push(subtractBreaks(rows));
        }
      } else {
        const rows = await db.select({ intervalType: scheduleIntervals.intervalType, startsAt: scheduleIntervals.startsAt, endsAt: scheduleIntervals.endsAt })
          .from(scheduleIntervals).where(and(
            eq(scheduleIntervals.organizationId, context.organizationId),
            eq(scheduleIntervals.weeklyScheduleId, schedule.id),
            eq(scheduleIntervals.dayOfWeek, weekday),
          ));
        breakIntervals.push(...rows.filter(row => row.intervalType === "break").map(row => ({ startsAt: row.startsAt.slice(0,5), endsAt: row.endsAt.slice(0,5) })));
        constraints.push(subtractBreaks(rows));
      }
    }
  }

  const [schoolSchedule] = await db.select({ id: organizationWeeklySchedules.id }).from(organizationWeeklySchedules).where(and(
    eq(organizationWeeklySchedules.organizationId, context.organizationId),
    schoolId ? eq(organizationWeeklySchedules.schoolId, schoolId) : isNull(organizationWeeklySchedules.schoolId),
    eq(organizationWeeklySchedules.isActive, true),
    lte(organizationWeeklySchedules.effectiveFrom, date),
  )).orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
  if (schoolSchedule) {
    const [override] = await db.select({ id: organizationScheduleOverrides.id, isWorkingDay: organizationScheduleOverrides.isWorkingDay })
      .from(organizationScheduleOverrides).where(and(
        eq(organizationScheduleOverrides.organizationId, context.organizationId),
        schoolId ? eq(organizationScheduleOverrides.schoolId, schoolId) : isNull(organizationScheduleOverrides.schoolId),
        eq(organizationScheduleOverrides.overrideDate, date),
      )).limit(1);
    if (override) {
      if (!override.isWorkingDay) constraints.push([]);
      else {
        const rows = await db.select({ intervalType: organizationScheduleOverrideIntervals.intervalType, startsAt: organizationScheduleOverrideIntervals.startsAt, endsAt: organizationScheduleOverrideIntervals.endsAt })
          .from(organizationScheduleOverrideIntervals).where(and(
            eq(organizationScheduleOverrideIntervals.organizationId, context.organizationId),
            eq(organizationScheduleOverrideIntervals.scheduleOverrideId, override.id),
          ));
        breakIntervals.push(...rows.filter(row => row.intervalType === "break").map(row => ({ startsAt: row.startsAt.slice(0,5), endsAt: row.endsAt.slice(0,5) })));
        schoolWorkingIntervals = subtractBreaks(rows);
        constraints.push(schoolWorkingIntervals);
      } else {
        schoolWorkingIntervals = [];
        constraints.push([]);
      }
    } else {
      const rows = await db.select({ intervalType: organizationScheduleIntervals.intervalType, startsAt: organizationScheduleIntervals.startsAt, endsAt: organizationScheduleIntervals.endsAt })
        .from(organizationScheduleIntervals).where(and(
          eq(organizationScheduleIntervals.organizationId, context.organizationId),
          eq(organizationScheduleIntervals.weeklyScheduleId, schoolSchedule.id),
          eq(organizationScheduleIntervals.dayOfWeek, weekday),
        ));
      breakIntervals.push(...rows.filter(row => row.intervalType === "break").map(row => ({ startsAt: row.startsAt.slice(0,5), endsAt: row.endsAt.slice(0,5) })));
      schoolWorkingIntervals = subtractBreaks(rows);
      constraints.push(schoolWorkingIntervals);
    }
  } else {
    schoolWorkingIntervals = [];
    constraints.push([]);
  }

  if (!constraints.length) return NextResponse.json({ intervals: null, schoolWorkingIntervals, breaks: breakIntervals, schoolLessons, instructorLessons }, { headers });
  const intervals = constraints.slice(1).reduce((current, next) => intersect(current, next), constraints[0]);
  return NextResponse.json({ intervals, schoolWorkingIntervals, breaks: breakIntervals, schoolLessons, instructorLessons }, { headers });
}
