import { NextResponse } from "next/server";
import { and, asc, eq, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { instructorCalendarProposals, instructorSchoolPreferences, lessons, mobileSyncMappings, payments, schools, studentCourses, students } from "@/lib/db/schema";
import { getMobileOrganizationContexts } from "@/lib/mobile-organization-context";
import { verifyMobileAccessToken } from "@/lib/mobile-auth";
import { getChronologicalCourseLessonNumbers } from "@/lib/course-lesson-numbering";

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
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ") ||
      !verifyMobileAccessToken(authorization.slice("Bearer ".length).trim())) {
    return error("Unauthorized", 401);
  }
  const contexts = await getMobileOrganizationContexts(authorization);
  // A valid mobile identity without a connected school is a supported local-only mode.
  if (contexts.length === 0) {
    return NextResponse.json({
      lessons: [], deletedLessonIds: [], proposals: [], serverTime: new Date().toISOString(),
    }, { headers });
  }

  const url = new URL(request.url);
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
    await db.update(instructorCalendarProposals).set({
      status: "expired",
      resolvedAt: serverTime,
      version: sql`${instructorCalendarProposals.version} + 1`,
      updatedAt: serverTime,
    }).where(and(
      eq(instructorCalendarProposals.organizationId, context.organizationId),
      eq(instructorCalendarProposals.instructorId, context.instructorId),
      eq(instructorCalendarProposals.status, "pending"),
      lte(instructorCalendarProposals.expiresAt, serverTime),
    ));

    const conditions = [
      eq(lessons.organizationId, context.organizationId),
      eq(lessons.instructorId, context.instructorId),
      isNull(lessons.deletedAt),
      ne(lessons.status, "cancelled"),
    ];
    if (sinceDate) conditions.push(or(
      gte(lessons.updatedAt, sinceDate),
      gte(studentCourses.updatedAt, sinceDate),
    ) as never);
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
      studentCourseName: studentCourses.nameSnapshot,
      studentCourseTotal: studentCourses.totalLessons,
      studentCourseCompleted: studentCourses.completedLessons,
      studentCoursePaid: studentCourses.paidLessons,
      studentCourseClosed: studentCourses.isClosed,
      studentCourseStatus: studentCourses.status,
      lessonTypeId: lessons.lessonTypeId,
      lessonTypeName: lessons.lessonTypeNameSnapshot,
      courseName: lessons.courseNameSnapshot,
      lessonNumber: lessons.lessonNumber,
      courseTotal: lessons.courseTotalSnapshot,
      durationMinutes: lessons.durationMinutes,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
      status: lessons.status,
      paymentReceived: sql<boolean>`exists (select 1 from payments where payments.organization_id = ${lessons.organizationId} and payments.lesson_id = ${lessons.id} and payments.status = 'paid')`,
      priceAmount: lessons.priceAmount,
      currency: lessons.currency,
      notes: lessons.notes,
      // Canonical school FK drives location identity; snapshots remain historical display fallbacks.
      schoolName: sql<string | null>`coalesce(${schools.name}, ${lessons.schoolNameSnapshot})`,
      schoolId: lessons.schoolId,
      // Instructor preference overrides historical color; school color is the final display fallback.
      schoolColor: sql<string | null>`coalesce(${instructorSchoolPreferences.color}, ${lessons.schoolColorSnapshot}, ${schools.color})`,
      rentAmount: lessons.rentAmount,
    }).from(lessons)
      .innerJoin(students, and(
        eq(students.id, lessons.studentId),
        eq(students.organizationId, lessons.organizationId),
      ))
      .leftJoin(studentCourses, and(
        eq(studentCourses.id, lessons.studentCourseId),
        eq(studentCourses.organizationId, lessons.organizationId),
        eq(studentCourses.studentId, lessons.studentId),
        eq(studentCourses.instructorId, lessons.instructorId),
      ))
      .leftJoin(mobileSyncMappings, and(
        eq(mobileSyncMappings.organizationId, lessons.organizationId),
        eq(mobileSyncMappings.instructorId, lessons.instructorId),
        eq(mobileSyncMappings.entityType, "lesson"),
        eq(mobileSyncMappings.remoteId, lessons.id),
      ))
      .leftJoin(schools, and(
        eq(schools.organizationId, lessons.organizationId),
        eq(schools.id, lessons.schoolId),
      ))
      .leftJoin(instructorSchoolPreferences, and(
        eq(instructorSchoolPreferences.organizationId, lessons.organizationId),
        eq(instructorSchoolPreferences.instructorId, lessons.instructorId),
        eq(instructorSchoolPreferences.schoolId, lessons.schoolId),
      ))
      .where(and(...conditions))
      .orderBy(asc(lessons.startsAt));

    // Compute ordinals from the complete course history even for incremental
    // responses, so cached clients never receive stale creation-order numbers.
    const courseIds = Array.from(new Set(rows
      .map(item => item.studentCourseId)
      .filter((id): id is string => typeof id === "string")));
    const courseNumbers = new Map<string, number>();
    if (courseIds.length) {
      const allCourseSessions = await db.select({ id: lessons.id, startsAt: lessons.startsAt })
        .from(lessons).where(and(
          eq(lessons.organizationId, context.organizationId),
          eq(lessons.instructorId, context.instructorId),
          inArray(lessons.studentCourseId, courseIds),
          isNull(lessons.deletedAt),
        ));
      getChronologicalCourseLessonNumbers(allCourseSessions)
        .forEach(item => courseNumbers.set(item.id, item.lessonNumber));
    }
    const numberedRows = rows.map(item => ({
      ...item,
      lessonNumber: courseNumbers.get(item.id) ?? item.lessonNumber,
    }));

    const proposalConditions = [
      eq(instructorCalendarProposals.organizationId, context.organizationId),
      eq(instructorCalendarProposals.instructorId, context.instructorId),
    ];
    if (sinceDate) proposalConditions.push(gte(instructorCalendarProposals.updatedAt, sinceDate) as never);
    else proposalConditions.push(eq(instructorCalendarProposals.status, "pending") as never);
    const proposals = await db.select({
      id: instructorCalendarProposals.id,
      organizationId: instructorCalendarProposals.organizationId,
      lessonId: instructorCalendarProposals.lessonId,
      status: instructorCalendarProposals.status,
      proposedStartsAt: instructorCalendarProposals.proposedStartsAt,
      proposedEndsAt: instructorCalendarProposals.proposedEndsAt,
      expiresAt: instructorCalendarProposals.expiresAt,
      version: instructorCalendarProposals.version,
      updatedAt: instructorCalendarProposals.updatedAt,
    }).from(instructorCalendarProposals)
      .where(and(...proposalConditions))
      .orderBy(asc(instructorCalendarProposals.updatedAt));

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
          or(
            sql`${lessons.deletedAt} is not null`,
            eq(lessons.status, "cancelled"),
          ),
        ))
      : [];

    return { rows: numberedRows, deleted, proposals };
  }));

  return NextResponse.json(
    {
      lessons: groups.flatMap(group => group.rows).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
      deletedLessonIds: groups.flatMap(group => group.deleted),
      proposals: groups.flatMap(group => group.proposals),
      serverTime: serverTime.toISOString(),
    },
    { headers },
  );
}
