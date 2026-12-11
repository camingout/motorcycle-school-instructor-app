import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { organizationScheduleIntervals, organizationWeeklySchedules, schools } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
type Interval = { dayOfWeek: number; intervalType: "work" | "break"; startsAt: string; endsAt: string };

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}
function parseIntervals(value: unknown): Interval[] | null {
  if (!Array.isArray(value) || value.length > 140) return null;
  const rows: Interval[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const row = item as Record<string, unknown>;
    if (!Number.isInteger(row.dayOfWeek) || (row.dayOfWeek as number) < 0 || (row.dayOfWeek as number) > 6) return null;
    if (row.intervalType !== "work" && row.intervalType !== "break") return null;
    if (typeof row.startsAt !== "string" || !TIME.test(row.startsAt)) return null;
    if (typeof row.endsAt !== "string" || !TIME.test(row.endsAt) || row.endsAt <= row.startsAt) return null;
    rows.push({ dayOfWeek: row.dayOfWeek as number, intervalType: row.intervalType, startsAt: row.startsAt, endsAt: row.endsAt });
  }
  for (let day = 0; day <= 6; day++) {
    const dayRows = rows.filter((item) => item.dayOfWeek === day);
    const work = dayRows.filter((item) => item.intervalType === "work").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const breaks = dayRows.filter((item) => item.intervalType === "break").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    for (let i = 1; i < work.length; i++) if (work[i].startsAt < work[i - 1].endsAt) return null;
    for (let i = 1; i < breaks.length; i++) if (breaks[i].startsAt < breaks[i - 1].endsAt) return null;
    for (const pause of breaks) if (!work.some((shift) => pause.startsAt >= shift.startsAt && pause.endsAt <= shift.endsAt)) return null;
  }
  return rows;
}

export async function GET(request: Request) {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  const schoolId = new URL(request.url).searchParams.get("schoolId");
  if (schoolId && !UUID.test(schoolId)) return error("Invalid schoolId", 400);
  const db = getDb();
  if (schoolId) {
    const [school] = await db.select({ id: schools.id }).from(schools).where(and(
      eq(schools.id, schoolId), eq(schools.organizationId, context.organizationId), eq(schools.isActive, true),
    )).limit(1);
    if (!school) return error("School not found", 404);
  }
  const schoolScope = schoolId ? eq(organizationWeeklySchedules.schoolId, schoolId) : isNull(organizationWeeklySchedules.schoolId);
  const [schedule] = await db.select({
    id: organizationWeeklySchedules.id,
    name: organizationWeeklySchedules.name,
    timezone: organizationWeeklySchedules.timezone,
    slotStepMinutes: organizationWeeklySchedules.slotStepMinutes,
    effectiveFrom: organizationWeeklySchedules.effectiveFrom,
    updatedAt: organizationWeeklySchedules.updatedAt,
  }).from(organizationWeeklySchedules).where(and(
    eq(organizationWeeklySchedules.organizationId, context.organizationId),
    eq(organizationWeeklySchedules.isActive, true), schoolScope,
  )).orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
  if (!schedule) return NextResponse.json({ schedule: null, intervals: [] }, { headers });
  const intervals = await db.select({
    id: organizationScheduleIntervals.id,
    dayOfWeek: organizationScheduleIntervals.dayOfWeek,
    intervalType: organizationScheduleIntervals.intervalType,
    startsAt: organizationScheduleIntervals.startsAt,
    endsAt: organizationScheduleIntervals.endsAt,
  }).from(organizationScheduleIntervals).where(and(
    eq(organizationScheduleIntervals.organizationId, context.organizationId),
    eq(organizationScheduleIntervals.weeklyScheduleId, schedule.id),
  )).orderBy(asc(organizationScheduleIntervals.dayOfWeek), asc(organizationScheduleIntervals.startsAt));
  return NextResponse.json({ schedule, intervals: intervals.map((item) => ({
    ...item, startsAt: item.startsAt.slice(0, 5), endsAt: item.endsAt.slice(0, 5),
  })) }, { headers });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const record = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  const schoolId = record.schoolId === undefined || record.schoolId === null ? null : record.schoolId;
  if (schoolId !== null && (typeof schoolId !== "string" || !UUID.test(schoolId))) return error("Invalid schoolId", 400);
  const intervals = parseIntervals(record.intervals);
  if (!intervals) return error("Invalid schedule intervals", 400);
  const name = typeof record.name === "string" && record.name.trim() ? record.name.trim().slice(0, 120) : "Графік мотошколи";
  const timezone = typeof record.timezone === "string" && record.timezone.trim() ? record.timezone.trim().slice(0, 80) : "Europe/Kyiv";
  const slotStepMinutes = record.slotStepMinutes === undefined ? 15 : record.slotStepMinutes;
  if (![0, 15, 30, 60].includes(slotStepMinutes as number)) return error("Invalid slot step; use unrestricted, 15, 30 or 60 minutes", 400);
  try { new Intl.DateTimeFormat("en-US", { timeZone: timezone }); }
  catch { return error("Invalid timezone", 400); }

  const db = getDb();
  let schoolName: string | null = null;
  if (schoolId) {
    const [school] = await db.select({ id: schools.id, name: schools.name }).from(schools).where(and(
      eq(schools.id, schoolId as string), eq(schools.organizationId, context.organizationId), eq(schools.isActive, true),
    )).limit(1);
    if (!school) return error("School not found", 404);
    schoolName = school.name;
  }
  const schedule = await db.transaction(async (tx) => {
    const schoolScope = schoolId ? eq(organizationWeeklySchedules.schoolId, schoolId as string) : isNull(organizationWeeklySchedules.schoolId);
    const [existing] = await tx.select({ id: organizationWeeklySchedules.id }).from(organizationWeeklySchedules).where(and(
      eq(organizationWeeklySchedules.organizationId, context.organizationId), schoolScope,
      eq(organizationWeeklySchedules.isActive, true),
    )).orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
    let scheduleId: string;
    if (existing) {
      scheduleId = existing.id;
      await tx.update(organizationWeeklySchedules).set({ name, timezone, slotStepMinutes: slotStepMinutes as number, updatedAt: new Date() }).where(and(
        eq(organizationWeeklySchedules.id, scheduleId),
        eq(organizationWeeklySchedules.organizationId, context.organizationId), schoolScope,
      ));
      await tx.delete(organizationScheduleIntervals).where(and(
        eq(organizationScheduleIntervals.organizationId, context.organizationId),
        eq(organizationScheduleIntervals.weeklyScheduleId, scheduleId),
      ));
    } else {
      const [created] = await tx.insert(organizationWeeklySchedules).values({
        organizationId: context.organizationId, schoolId: schoolId as string | null, name: schoolName ? `Графік — ${schoolName}` : name, timezone, slotStepMinutes: slotStepMinutes as number, isActive: true,
      }).returning({ id: organizationWeeklySchedules.id });
      scheduleId = created.id;
    }
    if (intervals.length) await tx.insert(organizationScheduleIntervals).values(intervals.map((item) => ({
      organizationId: context.organizationId, weeklyScheduleId: scheduleId,
      dayOfWeek: item.dayOfWeek, intervalType: item.intervalType,
      startsAt: item.startsAt, endsAt: item.endsAt,
    })));
    return { id: scheduleId, name: schoolName ? `Графік — ${schoolName}` : name, schoolId, timezone, slotStepMinutes, intervalCount: intervals.length };
  });
  return NextResponse.json({ schedule }, { headers });
}
