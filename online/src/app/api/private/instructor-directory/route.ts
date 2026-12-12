import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { instructorSchoolAssignments, instructorSchoolPreferences, organizationScheduleIntervals, organizationWeeklySchedules, schools } from "@/lib/db/schema";
import { getMobileOrganizationContexts } from "@/lib/mobile-organization-context";
import { verifyMobileAccessToken } from "@/lib/mobile-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };
const SCHOOL_COLORS = [
  "#2563EB", "#0F9D78", "#D97706", "#8B5CF6",
  "#DB2777", "#0891B2", "#475569", "#92400E",
];

export async function PATCH(request: Request) {
  const contexts = await getMobileOrganizationContexts(request.headers.get("authorization"));
  if (contexts.length === 0) {
    return NextResponse.json({ error: "Unauthorized or no active instructor memberships" }, { status: 401, headers });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400, headers });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400, headers });
  }

  const value = body as Record<string, unknown>;
  const organizationId = value.organizationId;
  const schoolId = value.schoolId;
  const color = value.color;
  if (typeof organizationId !== "string" || typeof schoolId !== "string" ||
      typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) {
    return NextResponse.json({ error: "Invalid school color settings" }, { status: 400, headers });
  }

  const context = contexts.find(item => item.organizationId === organizationId);
  if (!context || context.organizationType !== "school") return NextResponse.json({ error: "Connected school context required" }, { status: 403, headers });

  const db = getDb();
  const [school] = await db.select({ id: schools.id }).from(schools).innerJoin(instructorSchoolAssignments, and(
    eq(instructorSchoolAssignments.organizationId, schools.organizationId),
    eq(instructorSchoolAssignments.instructorId, context.instructorId),
    eq(instructorSchoolAssignments.schoolId, schools.id),
  )).where(and(
    eq(schools.organizationId, organizationId),
    eq(schools.id, schoolId),
    eq(schools.isActive, true),
  )).limit(1);
  if (!school) return NextResponse.json({ error: "School not found" }, { status: 404, headers });

  await db.insert(instructorSchoolPreferences).values({
    organizationId,
    instructorId: context.instructorId,
    schoolId,
    color: color.toUpperCase(),
  }).onConflictDoUpdate({
    target: [
      instructorSchoolPreferences.organizationId,
      instructorSchoolPreferences.instructorId,
      instructorSchoolPreferences.schoolId,
    ],
    set: { color: color.toUpperCase(), updatedAt: new Date() },
  });

  return NextResponse.json({ updated: true, organizationId, schoolId, color: color.toUpperCase() }, { headers });
}

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ") ||
      !verifyMobileAccessToken(authorization.slice("Bearer ".length).trim())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  const allContexts = await getMobileOrganizationContexts(authorization);
  // Only assigned branches from connected motorcycle-school organizations are exposed.
  // Personal schools remain local Android records and are never pulled from Neon.
  const contexts = allContexts;
  if (contexts.length === 0) return NextResponse.json({ schools: [] }, { headers });

  const db = getDb();
  const schoolGroups = await Promise.all(contexts.map(async (context) => {
    const rows = await db.select({
      id: schools.id,
      name: schools.name,
      createdAt: schools.createdAt,
      color: instructorSchoolPreferences.color,
    }).from(schools).innerJoin(instructorSchoolAssignments, and(
      eq(instructorSchoolAssignments.organizationId, schools.organizationId),
      eq(instructorSchoolAssignments.instructorId, context.instructorId),
      eq(instructorSchoolAssignments.schoolId, schools.id),
    )).leftJoin(instructorSchoolPreferences, and(
      eq(instructorSchoolPreferences.organizationId, schools.organizationId),
      eq(instructorSchoolPreferences.instructorId, context.instructorId),
      eq(instructorSchoolPreferences.schoolId, schools.id),
    )).where(and(
      eq(schools.organizationId, context.organizationId),
      eq(schools.isActive, true),
    )).orderBy(asc(schools.createdAt), asc(schools.name));
    return { context, rows };
  }));

  const existingPreferenceCount = schoolGroups.reduce(
    (count, group) => count + group.rows.filter(row => row.color !== null).length,
    0,
  );

  // Allocate the next palette colors to newly linked schools. Preferences are
  // instructor-specific, so another instructor's color is never reused as authority.
  await db.transaction(async (tx) => {
    let nextColorIndex = existingPreferenceCount;
    for (const group of schoolGroups) {
      for (const school of group.rows) {
        if (school.color) continue;
        const color = SCHOOL_COLORS[nextColorIndex % SCHOOL_COLORS.length];
        nextColorIndex += 1;
        await tx.insert(instructorSchoolPreferences).values({
          organizationId: group.context.organizationId,
          instructorId: group.context.instructorId,
          schoolId: school.id,
          color,
        }).onConflictDoNothing();
      }
    }
  });

  const schoolsForInstructor = await Promise.all(contexts.map(async (context) => {
    const rows = await db.select({
      id: schools.id,
      name: schools.name,
      color: instructorSchoolPreferences.color,
    }).from(schools).innerJoin(instructorSchoolAssignments, and(
      eq(instructorSchoolAssignments.organizationId, schools.organizationId),
      eq(instructorSchoolAssignments.instructorId, context.instructorId),
      eq(instructorSchoolAssignments.schoolId, schools.id),
    )).innerJoin(instructorSchoolPreferences, and(
      eq(instructorSchoolPreferences.organizationId, schools.organizationId),
      eq(instructorSchoolPreferences.instructorId, context.instructorId),
      eq(instructorSchoolPreferences.schoolId, schools.id),
    )).where(and(
      eq(schools.organizationId, context.organizationId),
      eq(schools.isActive, true),
    )).orderBy(asc(schools.createdAt), asc(schools.name));

    return Promise.all(rows.map(async school => {
      // Only return the operational schedule for this exact assigned branch.
      // The organization showcase schedule (school_id IS NULL) is not a branch schedule.
      const [weeklySchedule] = await db.select({
        id: organizationWeeklySchedules.id,
        timezone: organizationWeeklySchedules.timezone,
        effectiveFrom: organizationWeeklySchedules.effectiveFrom,
      }).from(organizationWeeklySchedules).where(and(
        eq(organizationWeeklySchedules.organizationId, context.organizationId),
        eq(organizationWeeklySchedules.schoolId, school.id),
        eq(organizationWeeklySchedules.isActive, true),
      )).orderBy(desc(organizationWeeklySchedules.effectiveFrom), desc(organizationWeeklySchedules.updatedAt)).limit(1);

      const intervals = weeklySchedule ? await db.select({
        dayOfWeek: organizationScheduleIntervals.dayOfWeek,
        intervalType: organizationScheduleIntervals.intervalType,
        startsAt: organizationScheduleIntervals.startsAt,
        endsAt: organizationScheduleIntervals.endsAt,
      }).from(organizationScheduleIntervals).where(and(
        eq(organizationScheduleIntervals.organizationId, context.organizationId),
        eq(organizationScheduleIntervals.weeklyScheduleId, weeklySchedule.id),
      )).orderBy(asc(organizationScheduleIntervals.dayOfWeek), asc(organizationScheduleIntervals.startsAt)) : [];

      return {
        id: context.organizationId + ":" + school.id,
        schoolId: school.id,
        organizationId: context.organizationId,
        organizationName: context.organizationName,
        name: school.name,
        color: school.color,
        active: true,
        source: "organization" as const,
        weeklySchedule: weeklySchedule ? {
          timezone: weeklySchedule.timezone,
          effectiveFrom: weeklySchedule.effectiveFrom,
          intervals: intervals.map(item => ({
            ...item,
            startsAt: item.startsAt.slice(0, 5),
            endsAt: item.endsAt.slice(0, 5),
          })),
        } : null,
      };
    }));
  }));

  return NextResponse.json(
    { schools: schoolsForInstructor.flat() },
    { headers },
  );
}
