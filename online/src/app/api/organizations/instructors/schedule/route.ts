import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, scheduleIntervals, weeklySchedules } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

type Interval = {
  dayOfWeek: number;
  intervalType: "work" | "break";
  startsAt: string;
  endsAt: string;
};

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function parseIntervals(value: unknown): Interval[] | null {
  if (!Array.isArray(value) || value.length > 140) return null;
  const intervals: Interval[] = [];

  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const row = item as Record<string, unknown>;
    if (!Number.isInteger(row.dayOfWeek) || (row.dayOfWeek as number) < 0 || (row.dayOfWeek as number) > 6) return null;
    if (row.intervalType !== "work" && row.intervalType !== "break") return null;
    if (typeof row.startsAt !== "string" || !TIME.test(row.startsAt)) return null;
    if (typeof row.endsAt !== "string" || !TIME.test(row.endsAt) || row.endsAt <= row.startsAt) return null;
    intervals.push({
      dayOfWeek: row.dayOfWeek as number,
      intervalType: row.intervalType,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
    });
  }

  for (let day = 0; day <= 6; day++) {
    const dayRows = intervals.filter((item) => item.dayOfWeek === day);
    const work = dayRows.filter((item) => item.intervalType === "work").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const breaks = dayRows.filter((item) => item.intervalType === "break").sort((a, b) => a.startsAt.localeCompare(b.startsAt));

    for (let i = 1; i < work.length; i++) {
      if (work[i].startsAt < work[i - 1].endsAt) return null;
    }
    for (let i = 1; i < breaks.length; i++) {
      if (breaks[i].startsAt < breaks[i - 1].endsAt) return null;
    }
    for (const pause of breaks) {
      if (!work.some((shift) => pause.startsAt >= shift.startsAt && pause.endsAt <= shift.endsAt)) return null;
    }
  }

  return intervals;
}

async function getInstructorId(request: Request) {
  const instructorId = new URL(request.url).searchParams.get("instructorId");
  if (!instructorId || !UUID.test(instructorId)) return null;
  return instructorId;
}

export async function GET(request: Request) {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const instructorId = await getInstructorId(request);
  if (!instructorId) return error("Valid instructorId is required", 400);

  const db = getDb();
  const [instructor] = await db.select({ id: instructors.id }).from(instructors).where(and(
    eq(instructors.id, instructorId),
    eq(instructors.organizationId, context.organizationId),
    eq(instructors.isActive, true),
  )).limit(1);
  if (!instructor) return error("Instructor not found", 404);

  const [schedule] = await db.select({
    id: weeklySchedules.id,
    name: weeklySchedules.name,
    timezone: weeklySchedules.timezone,
    slotStepMinutes: weeklySchedules.slotStepMinutes,
    effectiveFrom: weeklySchedules.effectiveFrom,
    updatedAt: weeklySchedules.updatedAt,
  }).from(weeklySchedules).where(and(
    eq(weeklySchedules.organizationId, context.organizationId),
    eq(weeklySchedules.instructorId, instructorId),
    eq(weeklySchedules.isActive, true),
  )).orderBy(desc(weeklySchedules.effectiveFrom)).limit(1);

  if (!schedule) return NextResponse.json({ schedule: null, intervals: [] }, { headers });

  const intervals = await db.select({
    id: scheduleIntervals.id,
    dayOfWeek: scheduleIntervals.dayOfWeek,
    intervalType: scheduleIntervals.intervalType,
    startsAt: scheduleIntervals.startsAt,
    endsAt: scheduleIntervals.endsAt,
  }).from(scheduleIntervals).where(and(
    eq(scheduleIntervals.organizationId, context.organizationId),
    eq(scheduleIntervals.weeklyScheduleId, schedule.id),
  )).orderBy(asc(scheduleIntervals.dayOfWeek), asc(scheduleIntervals.startsAt));

  return NextResponse.json({
    schedule,
    intervals: intervals.map((item) => ({
      ...item,
      startsAt: item.startsAt.slice(0, 5),
      endsAt: item.endsAt.slice(0, 5),
    })),
  }, { headers });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const instructorId = await getInstructorId(request);
  if (!instructorId) return error("Valid instructorId is required", 400);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Invalid JSON body", 400);
  }
  const record = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  const intervals = parseIntervals(record.intervals);
  if (!intervals) return error("Invalid schedule intervals", 400);
  const name = typeof record.name === "string" && record.name.trim()
    ? record.name.trim().slice(0, 120)
    : "Основний графік";
  const timezone = typeof record.timezone === "string" && record.timezone.trim()
    ? record.timezone.trim().slice(0, 80)
    : "Europe/Kyiv";
  const slotStepMinutes = record.slotStepMinutes === undefined ? 15 : record.slotStepMinutes;
  if (![0, 15, 30, 60].includes(slotStepMinutes as number)) return error("Invalid slot step; use unrestricted, 15, 30 or 60 minutes", 400);
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    return error("Invalid timezone", 400);
  }

  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [instructor] = await tx.select({ id: instructors.id }).from(instructors).where(and(
      eq(instructors.id, instructorId),
      eq(instructors.organizationId, context.organizationId),
      eq(instructors.isActive, true),
    )).limit(1);
    if (!instructor) return null;

    const now = new Date();
    const [existing] = await tx.select({ id: weeklySchedules.id }).from(weeklySchedules).where(and(
      eq(weeklySchedules.organizationId, context.organizationId),
      eq(weeklySchedules.instructorId, instructorId),
      eq(weeklySchedules.isActive, true),
    )).orderBy(desc(weeklySchedules.effectiveFrom)).limit(1);

    let scheduleId: string;
    if (existing) {
      scheduleId = existing.id;
      await tx.update(weeklySchedules).set({
        name,
        timezone,
        slotStepMinutes: slotStepMinutes as number,
        updatedAt: now,
      }).where(and(
        eq(weeklySchedules.id, scheduleId),
        eq(weeklySchedules.organizationId, context.organizationId),
      ));
      await tx.delete(scheduleIntervals).where(and(
        eq(scheduleIntervals.organizationId, context.organizationId),
        eq(scheduleIntervals.weeklyScheduleId, scheduleId),
      ));
    } else {
      const [created] = await tx.insert(weeklySchedules).values({
        organizationId: context.organizationId,
        instructorId,
        name,
        timezone,
        slotStepMinutes: slotStepMinutes as number,
        isActive: true,
      }).returning({ id: weeklySchedules.id });
      scheduleId = created.id;
    }

    if (intervals.length) {
      await tx.insert(scheduleIntervals).values(intervals.map((item) => ({
        organizationId: context.organizationId,
        weeklyScheduleId: scheduleId,
        dayOfWeek: item.dayOfWeek,
        intervalType: item.intervalType,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
      })));
    }

    return { id: scheduleId, name, timezone, slotStepMinutes, intervalCount: intervals.length };
  });

  if (!result) return error("Instructor not found", 404);
  return NextResponse.json({ schedule: result }, { headers });
}
