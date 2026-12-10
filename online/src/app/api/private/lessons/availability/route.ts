import { and, asc, desc, eq, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import {
  instructors, weeklySchedules, scheduleIntervals, scheduleOverrides, scheduleOverrideIntervals,
  organizationWeeklySchedules, organizationScheduleIntervals, organizationScheduleOverrides,
  organizationScheduleOverrideIntervals,
} from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const DATE = /^\\d{4}-\\d{2}-\\d{2}$/;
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
  const context = await getRequestOrganizationContext(request);
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const date = new URL(request.url).searchParams.get("date");
  if (!date || !DATE.test(date) || new Date(date + "T00:00:00Z").toISOString().slice(0,10) !== date) {
    return NextResponse.json({ error: "Valid date is required" }, { status: 400, headers });
  }
  const db = getDb();
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  const constraints: Interval[][] = [];

  if (context.instructorId) {
    const [schedule] = await db.select({ id: weeklySchedules.id }).from(weeklySchedules).where(and(
      eq(weeklySchedules.organizationId, context.organizationId),
      eq(weeklySchedules.instructorId, context.instructorId),
      eq(weeklySchedules.isActive, true),
      lte(weeklySchedules.effectiveFrom, date),
    )).orderBy(desc(weeklySchedules.effectiveFrom)).limit(1);
    if (schedule) {
      const [override] = await db.select({ id: scheduleOverrides.id, isWorkingDay: scheduleOverrides.isWorkingDay })
        .from(scheduleOverrides).where(and(
          eq(scheduleOverrides.organizationId, context.organizationId),
          eq(scheduleOverrides.instructorId, context.instructorId),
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
          constraints.push(subtractBreaks(rows));
        }
      } else {
        const rows = await db.select({ intervalType: scheduleIntervals.intervalType, startsAt: scheduleIntervals.startsAt, endsAt: scheduleIntervals.endsAt })
          .from(scheduleIntervals).where(and(
            eq(scheduleIntervals.organizationId, context.organizationId),
            eq(scheduleIntervals.weeklyScheduleId, schedule.id),
            eq(scheduleIntervals.dayOfWeek, weekday),
          ));
        constraints.push(subtractBreaks(rows));
      }
    }
  }

  const [schoolSchedule] = await db.select({ id: organizationWeeklySchedules.id }).from(organizationWeeklySchedules).where(and(
    eq(organizationWeeklySchedules.organizationId, context.organizationId),
    eq(organizationWeeklySchedules.isActive, true),
    lte(organizationWeeklySchedules.effectiveFrom, date),
  )).orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
  if (schoolSchedule) {
    const [override] = await db.select({ id: organizationScheduleOverrides.id, isWorkingDay: organizationScheduleOverrides.isWorkingDay })
      .from(organizationScheduleOverrides).where(and(
        eq(organizationScheduleOverrides.organizationId, context.organizationId),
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
        constraints.push(subtractBreaks(rows));
      }
    } else {
      const rows = await db.select({ intervalType: organizationScheduleIntervals.intervalType, startsAt: organizationScheduleIntervals.startsAt, endsAt: organizationScheduleIntervals.endsAt })
        .from(organizationScheduleIntervals).where(and(
          eq(organizationScheduleIntervals.organizationId, context.organizationId),
          eq(organizationScheduleIntervals.weeklyScheduleId, schoolSchedule.id),
          eq(organizationScheduleIntervals.dayOfWeek, weekday),
        ));
      constraints.push(subtractBreaks(rows));
    }
  }

  if (!constraints.length) return NextResponse.json({ intervals: null }, { headers });
  const intervals = constraints.slice(1).reduce((current, next) => intersect(current, next), constraints[0]);
  return NextResponse.json({ intervals }, { headers });
}
