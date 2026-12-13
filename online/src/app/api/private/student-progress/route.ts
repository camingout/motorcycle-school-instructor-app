import { NextResponse } from "next/server";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { students, studentCourses, courseTemplates, lessons, payments } from "@/lib/db/schema";
import { calculateCourseHourProgress } from "@/lib/course-hour-progress";
import { getChronologicalCourseLessonNumbers } from "@/lib/course-lesson-numbering";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  if (context.role === "instructor" && !context.instructorId) {
    return NextResponse.json({ error: "Active instructor profile required" }, { status: 403, headers });
  }

  const db = getDb();
  const studentRows = await db.select({ id: students.id })
    .from(students)
    .where(and(eq(students.organizationId, context.organizationId), eq(students.status, "active"), isNull(students.deletedAt)));
  const studentIds = studentRows.map(row => row.id);
  if (!studentIds.length) return NextResponse.json({ courses: [], lessons: [], payments: [] }, { headers });

  const [courses, lessonRows, paymentRows] = await Promise.all([
    db.select({
      id: studentCourses.id, studentId: studentCourses.studentId, instructorId: studentCourses.instructorId, name: studentCourses.nameSnapshot,
      courseTemplateId: studentCourses.courseTemplateId, lessonTypeId: courseTemplates.lessonTypeId,
      totalLessons: studentCourses.totalLessons, completedLessons: studentCourses.completedLessons,
      paidLessons: studentCourses.paidLessons, status: studentCourses.status, isClosed: studentCourses.isClosed,
    }).from(studentCourses).leftJoin(courseTemplates, and(
      eq(courseTemplates.id, studentCourses.courseTemplateId),
      eq(courseTemplates.organizationId, context.organizationId),
    )).where(and(
      eq(studentCourses.organizationId, context.organizationId),
      inArray(studentCourses.studentId, studentIds),
      inArray(studentCourses.status, ["active", "completed"]),
    )).orderBy(asc(studentCourses.createdAt)),
    db.select({
      id: lessons.id, studentId: lessons.studentId, instructorId: lessons.instructorId, studentCourseId: lessons.studentCourseId,
      lessonTypeName: lessons.lessonTypeNameSnapshot, lessonNumber: lessons.lessonNumber,
      status: lessons.status, startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes,
    }).from(lessons).where(and(
      eq(lessons.organizationId, context.organizationId),
      inArray(lessons.studentId, studentIds),
      isNull(lessons.deletedAt),
    )).orderBy(asc(lessons.startsAt), asc(lessons.id)),
    db.select({
      lessonId: payments.lessonId, studentCourseId: payments.studentCourseId, status: payments.status,
    }).from(payments).where(and(
      eq(payments.organizationId, context.organizationId),
      inArray(payments.studentId, studentIds),
      eq(payments.status, "paid"),
    )),
  ]);

  // Number standalone/repeated lessons independently per student and instructor.
  // Course sessions keep their persisted lessonNumber; cancelled/no-show and trial
  // lessons do not consume a one-off sequence position.
  const oneOffGroups = new Map<string, typeof lessonRows>();
  for (const item of lessonRows) {
    if (item.studentCourseId || ["cancelled", "no_show"].includes(item.status) ||
        item.lessonTypeName.trim().toLocaleLowerCase("uk-UA") === "пробне заняття") continue;
    const key = item.studentId + ":" + item.instructorId;
    const group = oneOffGroups.get(key) ?? [];
    group.push(item);
    oneOffGroups.set(key, group);
  }
  const oneOffNumberByLessonId = new Map<string, number>();
  Array.from(oneOffGroups.values()).forEach(group => {
    group.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id));
    group.forEach((item, index) => oneOffNumberByLessonId.set(item.id, index + 1));
  });

  const courseSessions = lessonRows.filter(item => item.studentCourseId);
  const chronologicalCourseNumberByLessonId = new Map<string, number>();
  const courseSessionsById = new Map<string, typeof courseSessions>();
  for (const item of courseSessions) {
    const group = courseSessionsById.get(item.studentCourseId!) ?? [];
    group.push(item);
    courseSessionsById.set(item.studentCourseId!, group);
  }
  Array.from(courseSessionsById.values()).forEach(group => {
    getChronologicalCourseLessonNumbers(group)
      .forEach(item => chronologicalCourseNumberByLessonId.set(item.id, item.lessonNumber));
  });

  const roundUnits = (value: number) => Math.round(value * 10) / 10;
  const coursesWithProgress = courses.map(course => {
    const courseLessons = lessonRows.filter(item => item.studentCourseId === course.id);
    const validLessons = courseLessons.filter(item => !["cancelled", "no_show"].includes(item.status));
    const completedLessons = roundUnits(validLessons
      .filter(item => item.status === "completed")
      .reduce((sum, item) => sum + Math.round(item.durationMinutes / 60 * 10) / 10, 0));
    const plannedLessons = roundUnits(validLessons
      .reduce((sum, item) => sum + Math.round(item.durationMinutes / 60 * 10) / 10, 0));
    return { ...course, completedLessons, plannedLessons };
  });

  // Same per-session rounding, status exclusions and chronological ordering as Android.
  const totalsByCourseId = new Map<string, number>();
  for (const course of coursesWithProgress) totalsByCourseId.set(course.id, course.totalLessons);
  const progressByLessonId = calculateCourseHourProgress(lessonRows, totalsByCourseId);
  const lessonsWithProgress = lessonRows.map(item => ({
    ...item,
    lessonNumber: chronologicalCourseNumberByLessonId.get(item.id) ?? item.lessonNumber,
    courseProgressEnd: progressByLessonId.get(item.id)?.courseProgressEnd ?? null,
    courseTotal: progressByLessonId.get(item.id)?.courseTotal ?? null,
    oneOffNumber: oneOffNumberByLessonId.get(item.id) ?? null,
  }));

  return NextResponse.json({ courses: coursesWithProgress, lessons: lessonsWithProgress, payments: paymentRows }, { headers });
}


export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || (() => { try { return new URL(origin).origin !== new URL(request.url).origin; } catch { return true; } })()) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers });
  }
  const context = await getRequestOrganizationContext(request);
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  if (context.role === "instructor" && !context.instructorId) {
    return NextResponse.json({ error: "Active instructor profile required" }, { status: 403, headers });
  }
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400, headers }); }
  const courseId = typeof body.courseId === "string" ? body.courseId : "";
  const paidLessons = body.paidLessons;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courseId) ||
      typeof paidLessons !== "number" || !Number.isInteger(paidLessons) || paidLessons < 0) {
    return NextResponse.json({ error: "Invalid course payment amount" }, { status: 400, headers });
  }
  const db = getDb();
  const conditions = [
    eq(studentCourses.id, courseId),
    eq(studentCourses.organizationId, context.organizationId),
    eq(studentCourses.status, "active"),
  ];
  if (context.role === "instructor") conditions.push(eq(studentCourses.instructorId, context.instructorId!));
  const [course] = await db.select({ id: studentCourses.id, totalLessons: studentCourses.totalLessons })
    .from(studentCourses).where(and(...conditions)).limit(1);
  if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404, headers });
  if (paidLessons > course.totalLessons) {
    return NextResponse.json({ error: "Paid lessons cannot exceed course length" }, { status: 400, headers });
  }
  const [updated] = await db.update(studentCourses).set({ paidLessons, updatedAt: new Date() })
    .where(and(eq(studentCourses.id, courseId), eq(studentCourses.organizationId, context.organizationId)))
    .returning({ id: studentCourses.id, paidLessons: studentCourses.paidLessons });
  return NextResponse.json({ course: updated }, { headers });
}
