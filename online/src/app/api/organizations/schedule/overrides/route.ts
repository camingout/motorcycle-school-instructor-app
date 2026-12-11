import { and, asc, eq, gte, isNull, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { organizationScheduleOverrides, organizationScheduleOverrideIntervals, schools } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Interval = { intervalType: "work" | "break"; startsAt: string; endsAt: string };

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
function parseIntervals(value: unknown): Interval[] | null {
  if (!Array.isArray(value) || value.length > 40) return null;
  const rows: Interval[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const row = item as Record<string, unknown>;
    if (row.intervalType !== "work" && row.intervalType !== "break") return null;
    if (typeof row.startsAt !== "string" || !TIME.test(row.startsAt)) return null;
    if (typeof row.endsAt !== "string" || !TIME.test(row.endsAt) || row.endsAt <= row.startsAt) return null;
    rows.push({ intervalType: row.intervalType, startsAt: row.startsAt, endsAt: row.endsAt });
  }
  for (const type of ["work", "break"] as const) {
    const sorted = rows.filter(row => row.intervalType === type).sort((a,b) => a.startsAt.localeCompare(b.startsAt));
    for (let i=1;i<sorted.length;i++) if (sorted[i].startsAt < sorted[i-1].endsAt) return null;
  }
  const work = rows.filter(row => row.intervalType === "work");
  for (const pause of rows.filter(row => row.intervalType === "break")) {
    if (!work.some(shift => pause.startsAt >= shift.startsAt && pause.endsAt <= shift.endsAt)) return null;
  }
  return rows;
}

async function validateSchool(schoolId: string | null, organizationId: string) {
  if (!schoolId) return true;
  if (!UUID.test(schoolId)) return false;
  const [school] = await getDb().select({ id: schools.id }).from(schools).where(and(
    eq(schools.id, schoolId), eq(schools.organizationId, organizationId), eq(schools.isActive, true),
  )).limit(1);
  return Boolean(school);
}

export async function GET(request: Request) {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const schoolId = url.searchParams.get("schoolId");
  if ((from && !DATE.test(from)) || (to && !DATE.test(to))) return error("Invalid date range", 400);
  if (schoolId && !UUID.test(schoolId)) return error("Invalid schoolId", 400);
  if (!(await validateSchool(schoolId, context.organizationId))) return error("School not found", 404);
  const db = getDb();
  const filters = [
    eq(organizationScheduleOverrides.organizationId, context.organizationId),
    schoolId ? eq(organizationScheduleOverrides.schoolId, schoolId) : isNull(organizationScheduleOverrides.schoolId),
  ];
  if (from) filters.push(gte(organizationScheduleOverrides.overrideDate, from));
  if (to) filters.push(lte(organizationScheduleOverrides.overrideDate, to));
  const overrides = await db.select({
    id: organizationScheduleOverrides.id,
    overrideDate: organizationScheduleOverrides.overrideDate,
    isWorkingDay: organizationScheduleOverrides.isWorkingDay,
    note: organizationScheduleOverrides.note,
  }).from(organizationScheduleOverrides).where(and(...filters)).orderBy(asc(organizationScheduleOverrides.overrideDate));
  const result = await Promise.all(overrides.map(async item => {
    const intervals = await db.select({
      intervalType: organizationScheduleOverrideIntervals.intervalType,
      startsAt: organizationScheduleOverrideIntervals.startsAt,
      endsAt: organizationScheduleOverrideIntervals.endsAt,
    }).from(organizationScheduleOverrideIntervals).where(and(
      eq(organizationScheduleOverrideIntervals.organizationId, context.organizationId),
      eq(organizationScheduleOverrideIntervals.scheduleOverrideId, item.id),
    )).orderBy(asc(organizationScheduleOverrideIntervals.startsAt));
    return { ...item, intervals: intervals.map(row => ({ ...row, startsAt: row.startsAt.slice(0,5), endsAt: row.endsAt.slice(0,5) })) };
  }));
  return NextResponse.json({ overrides: result }, { headers });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const row = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  if (typeof row.overrideDate !== "string" || !DATE.test(row.overrideDate) ||
      new Date(row.overrideDate + "T00:00:00Z").toISOString().slice(0,10) !== row.overrideDate ||
      typeof row.isWorkingDay !== "boolean") return error("Invalid schedule exception", 400);
  const schoolId = row.schoolId === undefined || row.schoolId === null ? null : row.schoolId;
  if (schoolId !== null && typeof schoolId !== "string") return error("Invalid schoolId", 400);
  if (!(await validateSchool(schoolId as string | null, context.organizationId))) return error("School not found", 404);
  const intervals = parseIntervals(row.intervals);
  if (!intervals || (!row.isWorkingDay && intervals.length) || (row.isWorkingDay && !intervals.some(item => item.intervalType === "work"))) {
    return error("Invalid exception intervals", 400);
  }
  const note = typeof row.note === "string" ? row.note.trim().slice(0,240) || null : null;
  const db = getDb();
  const schoolScope = schoolId ? eq(organizationScheduleOverrides.schoolId, schoolId as string) : isNull(organizationScheduleOverrides.schoolId);
  const saved = await db.transaction(async tx => {
    const [existing] = await tx.select({ id: organizationScheduleOverrides.id }).from(organizationScheduleOverrides).where(and(
      eq(organizationScheduleOverrides.organizationId, context.organizationId),
      schoolScope,
      eq(organizationScheduleOverrides.overrideDate, row.overrideDate as string),
    )).limit(1);
    let id: string;
    if (existing) {
      id = existing.id;
      await tx.update(organizationScheduleOverrides).set({
        isWorkingDay: row.isWorkingDay as boolean, note, updatedAt: new Date(),
      }).where(and(eq(organizationScheduleOverrides.id,id),eq(organizationScheduleOverrides.organizationId,context.organizationId)));
      await tx.delete(organizationScheduleOverrideIntervals).where(and(
        eq(organizationScheduleOverrideIntervals.organizationId,context.organizationId),
        eq(organizationScheduleOverrideIntervals.scheduleOverrideId,id),
      ));
    } else {
      const [created] = await tx.insert(organizationScheduleOverrides).values({
        organizationId: context.organizationId, schoolId: schoolId as string | null,
        overrideDate: row.overrideDate as string, isWorkingDay: row.isWorkingDay as boolean, note,
      }).returning({ id: organizationScheduleOverrides.id });
      id = created.id;
    }
    if (intervals.length) await tx.insert(organizationScheduleOverrideIntervals).values(intervals.map(item => ({
      organizationId: context.organizationId, scheduleOverrideId: id,
      intervalType: item.intervalType, startsAt: item.startsAt, endsAt: item.endsAt,
    })));
    return { id, schoolId, overrideDate: row.overrideDate, isWorkingDay: row.isWorkingDay, note, intervals };
  });
  return NextResponse.json({ override: saved }, { headers });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  const url = new URL(request.url);
  const date = url.searchParams.get("date");
  const schoolId = url.searchParams.get("schoolId");
  if (!date || !DATE.test(date)) return error("Invalid date", 400);
  if (schoolId && !UUID.test(schoolId)) return error("Invalid schoolId", 400);
  if (!(await validateSchool(schoolId, context.organizationId))) return error("School not found", 404);
  const db = getDb();
  const schoolScope = schoolId ? eq(organizationScheduleOverrides.schoolId, schoolId) : isNull(organizationScheduleOverrides.schoolId);
  const removed = await db.transaction(async tx => {
    const [existing] = await tx.select({ id: organizationScheduleOverrides.id }).from(organizationScheduleOverrides).where(and(
      eq(organizationScheduleOverrides.organizationId,context.organizationId), schoolScope,
      eq(organizationScheduleOverrides.overrideDate,date),
    )).limit(1);
    if (!existing) return false;
    await tx.delete(organizationScheduleOverrideIntervals).where(and(
      eq(organizationScheduleOverrideIntervals.organizationId,context.organizationId),
      eq(organizationScheduleOverrideIntervals.scheduleOverrideId,existing.id),
    ));
    await tx.delete(organizationScheduleOverrides).where(and(
      eq(organizationScheduleOverrides.organizationId,context.organizationId),
      eq(organizationScheduleOverrides.id,existing.id),
    ));
    return true;
  });
  return NextResponse.json({ removed }, { headers });
}
