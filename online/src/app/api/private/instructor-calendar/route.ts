import { NextResponse } from "next/server";
import { and, asc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { instructorSchoolPreferences, lessons, mobileSyncMappings, payments, schools, students } from "@/lib/db/schema";
import { getMobileOrganizationContext, getMobileOrganizationContexts } from "@/lib/mobile-organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };

function validDate(value: string | null): value is string {
  return value !== null && Number.isFinite(Date.parse(value));
}

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

/**
 * Returns only lessons belonging to the authenticated instructor profiles across
 * their active organization memberships. Overlaps are deliberately not rejected:
 * the instructor's calendar client is responsible for displaying conflicts.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const allOrganizations = url.searchParams.get("scope") === "all";
  const contexts = allOrganizations
    ? await getMobileOrganizationContexts(request.headers.get("authorization"))
    : [await getMobileOrganizationContext(request.headers.get("authorization"), request.headers.get("x-organization-id"))].filter((context): context is NonNullable<typeof context> => context !== null);
  if (contexts.length === 0) return error("Unauthorized or active instructor organization required", 401);

  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const since = url.searchParams.get("since");
  if ((from && !validDate(from)) || (to && !validDate(to))) return error("Invalid date range", 400);
  if (since && !validDate(since)) return error("Invalid sync cursor", 400);
  if (from && to && Date.parse(from) > Date.parse(to)) return error("Invalid date range", 400);

  // Capture the cursor before reading. Any concurrent write after this instant
  // will be included in the next incremental request.
  const serverTime = new Date();
  const sinceDate = since ? new Date(since) : null;
  const db = getDb();
  const groups = await Promise.all(contexts.map(async (context) => {
    const conditions = [
      eq(lessons.organizationId, context.organizationId),
      eq(lessons.instructorId, context.instructorId),
      isNull(lessons.deletedAt),
    ];
    if (sinceDate) conditions.push(gte(lessons.updatedAt, sinceDate) as never);
    if (from) conditions.push(gte(lessons.startsAt, new Date(from)) as never);
    if (to) conditions.push(lte(lessons.startsAt, new Date(to)) as never);

    const rows = await db.select({
      id: lessons.id,
      organizationId: lessons.organizationId,
      localLessonId: mobileSyncMappings.localId,
      organizationName: sql<string>`${context.organizationName}`,
      studentId: lessons.studentId,
      studentName: students.fullName,
      studentPhone: students.phone,
      studentCourseId: lessons.studentCourseId,
      lessonTypeId: lessons.lessonTypeId,
      lessonTypeName: lessons.lessonTypeNameSnapshot,
      courseName: lessons.courseNameSnapshot,
      lessonNumber: lessons.lessonNumber,
      courseTotal: lessons.courseTotalSnapshot,
      durationMinutes: lessons.durationMinutes,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
      status: lessons.status,
      priceAmount: lessons.priceAmount,
      currency: lessons.currency,
      notes: lessons.notes,
      // Prefer the current school name when the lesson has a stable school ID.
      // Older lessons without an ID retain the historical name-based fallback.
      schoolName: sql<string | null>`coalesce(${schools.name}, ${lessons.schoolNameSnapshot})`,
      schoolId: sql<string | null>`coalesce(${lessons.schoolIdSnapshot}, ${schools.id})`,
      // Calendar colors are instructor-specific snapshots/preferences, never schools.color.
      schoolColor: sql<string | null>`coalesce(${lessons.schoolColorSnapshot}, ${instructorSchoolPreferences.color})`,
      rentAmount: lessons.rentAmount,
      paymentReceived: sql<boolean>`exists (select 1 from ${payments} p where p.organization_id = ${lessons.organizationId} and p.lesson_id = ${lessons.id} and p.status = 'paid')`,
      receivedAmount: sql<string | null>`(select sum(p.amount)::text from ${payments} p where p.organization_id = ${lessons.organizationId} and p.lesson_id = ${lessons.id} and p.status = 'paid')`,
    }).from(lessons)
      .innerJoin(students, and(
        eq(students.id, lessons.studentId),
        eq(students.organizationId, lessons.organizationId),
      ))
      .leftJoin(mobileSyncMappings, and(
        eq(mobileSyncMappings.organizationId, lessons.organizationId),
        eq(mobileSyncMappings.instructorId, lessons.instructorId),
        eq(mobileSyncMappings.entityType, "lesson"),
        eq(mobileSyncMappings.remoteId, lessons.id),
      ))
      .leftJoin(schools, and(
        eq(schools.organizationId, lessons.organizationId),
        or(
          eq(schools.id, lessons.schoolIdSnapshot),
          and(
            isNull(lessons.schoolIdSnapshot),
            eq(schools.name, lessons.schoolNameSnapshot),
          ),
        ),
      ))
      .leftJoin(instructorSchoolPreferences, and(
        eq(instructorSchoolPreferences.organizationId, lessons.organizationId),
        eq(instructorSchoolPreferences.instructorId, lessons.instructorId),
        eq(instructorSchoolPreferences.schoolId, sql`coalesce(${lessons.schoolIdSnapshot}, ${schools.id})`),
      ))
      .where(and(...conditions))
      .orderBy(asc(lessons.startsAt));

    const deleted = sinceDate
      ? await db.select({
          id: lessons.id,
          organizationId: lessons.organizationId,
          localLessonId: mobileSyncMappings.localId,
        }).from(lessons).leftJoin(mobileSyncMappings, and(
          eq(mobileSyncMappings.organizationId, lessons.organizationId),
          eq(mobileSyncMappings.instructorId, lessons.instructorId),
          eq(mobileSyncMappings.entityType, "lesson"),
          eq(mobileSyncMappings.remoteId, lessons.id),
        )).where(and(
          eq(lessons.organizationId, context.organizationId),
          eq(lessons.instructorId, context.instructorId),
          gte(lessons.updatedAt, sinceDate),
          // A tombstone is a retained row; it is never exposed as a lesson card.
          sql`${lessons.deletedAt} is not null`,
        ))
      : [];

    return { rows, deleted };
  }));

  return NextResponse.json(
    {
      lessons: groups.flatMap(group => group.rows).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
      deletedLessonIds: groups.flatMap(group => group.deleted),
      serverTime: serverTime.toISOString(),
    },
    { headers },
  );
}
