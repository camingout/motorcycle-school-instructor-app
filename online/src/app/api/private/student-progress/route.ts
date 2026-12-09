import { NextResponse } from "next/server";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { students, studentCourses, lessons, payments } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  if (!context.instructorId) return NextResponse.json({ error: "Active instructor profile required" }, { status: 403, headers });

  const db = getDb();
  const studentRows = await db.select({ id: students.id })
    .from(students)
    .where(and(eq(students.organizationId, context.organizationId), eq(students.status, "active"), isNull(students.deletedAt)));
  const studentIds = studentRows.map(row => row.id);
  if (!studentIds.length) return NextResponse.json({ courses: [], lessons: [], payments: [] }, { headers });

  const [courses, lessonRows, paymentRows] = await Promise.all([
    db.select({
      id: studentCourses.id, studentId: studentCourses.studentId, name: studentCourses.nameSnapshot,
      totalLessons: studentCourses.totalLessons, completedLessons: studentCourses.completedLessons,
      paidLessons: studentCourses.paidLessons, status: studentCourses.status, isClosed: studentCourses.isClosed,
    }).from(studentCourses).where(and(
      eq(studentCourses.organizationId, context.organizationId),
      eq(studentCourses.instructorId, context.instructorId),
      inArray(studentCourses.studentId, studentIds),
      eq(studentCourses.status, "active"),
    )).orderBy(asc(studentCourses.createdAt)),
    db.select({
      id: lessons.id, studentId: lessons.studentId, studentCourseId: lessons.studentCourseId,
      lessonTypeName: lessons.lessonTypeNameSnapshot, lessonNumber: lessons.lessonNumber,
      status: lessons.status, startsAt: lessons.startsAt,
    }).from(lessons).where(and(
      eq(lessons.organizationId, context.organizationId),
      eq(lessons.instructorId, context.instructorId),
      inArray(lessons.studentId, studentIds),
      isNull(lessons.deletedAt),
    )).orderBy(asc(lessons.startsAt)),
    db.select({
      lessonId: payments.lessonId, studentCourseId: payments.studentCourseId, status: payments.status,
    }).from(payments).where(and(
      eq(payments.organizationId, context.organizationId),
      inArray(payments.studentId, studentIds),
      eq(payments.status, "paid"),
    )),
  ]);

  return NextResponse.json({ courses, lessons: lessonRows, payments: paymentRows }, { headers });
}
