import { NextResponse } from "next/server";
import { and, asc, eq, gte, gt, isNull, lt, lte, sql } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructorCalendarProposals, instructors, lessons, students, studentCourses, lessonTypes } from "@/lib/db/schema";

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

export async function GET(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const requestedInstructorId = url.searchParams.get("instructorId");
  if ((from && !validDate(from)) || (to && !validDate(to)) || (requestedInstructorId && !UUID.test(requestedInstructorId))) {
    return error("Invalid query", 400);
  }
  if (from && to && Date.parse(from) > Date.parse(to)) return error("Invalid date range", 400);

  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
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

  const conditions = [
    eq(lessons.organizationId, context.organizationId),
    isNull(lessons.deletedAt),
  ];
  if (instructorFilter) conditions.push(eq(lessons.instructorId, instructorFilter) as never);
  if (from) conditions.push(gte(lessons.startsAt, new Date(from)) as never);
  if (to) conditions.push(lte(lessons.startsAt, new Date(to)) as never);

  const rows = await getDb().select({
    id: lessons.id, studentId: lessons.studentId, studentName: students.fullName,
    studentCourseId: lessons.studentCourseId, lessonTypeId: lessons.lessonTypeId,
    lessonTypeName: lessons.lessonTypeNameSnapshot, courseName: lessons.courseNameSnapshot,
    lessonNumber: lessons.lessonNumber, courseTotal: lessons.courseTotalSnapshot,
    durationMinutes: lessons.durationMinutes, startsAt: lessons.startsAt, endsAt: lessons.endsAt,
    status: lessons.status, priceAmount: lessons.priceAmount, currency: lessons.currency, notes: lessons.notes,
    schoolName: lessons.schoolNameSnapshot, rentAmount: lessons.rentAmount,
  }).from(lessons)
    .innerJoin(students, and(eq(students.id, lessons.studentId), eq(students.organizationId, context.organizationId)))
    .where(and(...conditions)).orderBy(asc(lessons.startsAt));
  return NextResponse.json({ lessons: rows }, { headers });
}

export async function POST(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (!isMobileBearer && !sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }

  const requestedInstructorId = body.instructorId;
  if (requestedInstructorId !== undefined && requestedInstructorId !== null &&
      (typeof requestedInstructorId !== "string" || !UUID.test(requestedInstructorId))) {
    return error("Invalid instructor", 400);
  }

  let instructorId: string;
  if (isMobileBearer || context.role === "instructor") {
    if (!context.instructorId) return error("Active instructor profile required", 403);
    if (requestedInstructorId && requestedInstructorId !== context.instructorId) {
      return error("Cannot create a lesson for another instructor", 403);
    }
    instructorId = context.instructorId;
  } else {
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
    instructorId = selectedInstructorId;
  }
  const studentId = body.studentId;
  const startsAt = body.startsAt;
  const endsAt = body.endsAt;
  const durationMinutes = body.durationMinutes;
  const lessonTypeName = body.lessonTypeName;
  if (typeof studentId !== "string" || !UUID.test(studentId) ||
      !validDate(startsAt) || !validDate(endsAt) || Date.parse(endsAt) <= Date.parse(startsAt) ||
      !Number.isInteger(durationMinutes) || Number(durationMinutes) < 1 || Number(durationMinutes) > 1440 ||
      typeof lessonTypeName !== "string" || !lessonTypeName.trim() || lessonTypeName.trim().length > 160) {
    return error("Invalid lesson data", 400);
  }
  const db = getDb();
  const [student] = await db.select({ id: students.id }).from(students).where(and(
    eq(students.id, studentId), eq(students.organizationId, context.organizationId),
    isNull(students.deletedAt), eq(students.status, "active"),
  )).limit(1);
  if (!student) return error("Student not found", 404);

  const studentCourseId = typeof body.studentCourseId === "string" && UUID.test(body.studentCourseId) ? body.studentCourseId : null;
  if (body.studentCourseId !== undefined && body.studentCourseId !== null && !studentCourseId) return error("Invalid course", 400);
  let course: { id: string; nameSnapshot: string; totalLessons: number; completedLessons: number } | undefined;
  if (studentCourseId) {
    const [found] = await db.select({
      id: studentCourses.id, nameSnapshot: studentCourses.nameSnapshot,
      totalLessons: studentCourses.totalLessons, completedLessons: studentCourses.completedLessons,
    }).from(studentCourses).where(and(
      eq(studentCourses.id, studentCourseId), eq(studentCourses.organizationId, context.organizationId),
      eq(studentCourses.studentId, studentId), eq(studentCourses.instructorId, context.instructorId),
      eq(studentCourses.status, "active"),
    )).limit(1);
    if (!found) return error("Course not found", 404);
    course = found;
  }

  const lessonTypeId = typeof body.lessonTypeId === "string" && UUID.test(body.lessonTypeId) ? body.lessonTypeId : null;
  if (body.lessonTypeId !== undefined && body.lessonTypeId !== null && !lessonTypeId) return error("Invalid lesson type", 400);
  let typeName = lessonTypeName.trim();
  if (lessonTypeId) {
    const [found] = await db.select({ name: lessonTypes.name }).from(lessonTypes).where(and(
      eq(lessonTypes.id, lessonTypeId), eq(lessonTypes.organizationId, context.organizationId),
      eq(lessonTypes.isActive, true),
    )).limit(1);
    if (!found) return error("Lesson type not found", 404);
    typeName = found.name;
  }
  const status = typeof body.status === "string" && statuses.includes(body.status as typeof statuses[number]) ? body.status : "scheduled";
  const notes = typeof body.notes === "string" ? body.notes.slice(0, 4000) : null;
  const priceAmount = typeof body.priceAmount === "number" && Number.isFinite(body.priceAmount) && body.priceAmount >= 0 ? String(body.priceAmount) : null;
  const starts = new Date(startsAt);
  const ends = new Date(endsAt);
  const created = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${context.organizationId + ":" + instructorId}))`);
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

    const [lesson] = await tx.insert(lessons).values({
      organizationId: context.organizationId, instructorId,
      studentId, studentCourseId, lessonTypeId, lessonTypeNameSnapshot: typeName,
      courseNameSnapshot: course?.nameSnapshot ?? null,
      lessonNumber: course ? course.completedLessons + 1 : null,
      courseTotalSnapshot: course?.totalLessons ?? null,
      durationMinutes: Number(durationMinutes), startsAt: starts, endsAt: ends,
      status, notes, priceAmount,
    }).returning({ id: lessons.id, startsAt: lessons.startsAt, endsAt: lessons.endsAt, status: lessons.status });
    return { lesson };
  });
  if ("error" in created && typeof created.error === "string" && typeof created.status === "number") {
    return error(created.error, created.status);
  }
  return NextResponse.json({ lesson: created.lesson }, { status: 201, headers });
}
