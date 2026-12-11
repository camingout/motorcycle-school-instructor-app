import { NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { courseTemplates, instructors, lessons, studentCourses, students } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  if (context.role !== "owner" && context.role !== "admin" && context.role !== "instructor") {
    return error("You do not have permission to enroll students in courses", 403);
  }
  if (context.role === "instructor" && !context.instructorId) {
    return error("Active instructor profile required", 403);
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const studentId = typeof body.studentId === "string" ? body.studentId : "";
  const requestedInstructorId = typeof body.instructorId === "string" ? body.instructorId : "";
  const instructorId = context.role === "instructor" ? context.instructorId! : requestedInstructorId;
  const courseTemplateId = typeof body.courseTemplateId === "string" ? body.courseTemplateId : "";
  const startedOn = typeof body.startedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startedOn)
    ? body.startedOn : null;
  if (!UUID.test(studentId) || !UUID.test(instructorId) || !UUID.test(courseTemplateId)) {
    return error("Оберіть учня, інструктора та шаблон курсу.", 400);
  }

  const db = getDb();
  const [student, instructor, template] = await Promise.all([
    db.select({ id: students.id }).from(students).where(and(
      eq(students.id, studentId), eq(students.organizationId, context.organizationId),
      eq(students.status, "active"), isNull(students.deletedAt),
    )).limit(1),
    db.select({ id: instructors.id }).from(instructors).where(and(
      eq(instructors.id, instructorId), eq(instructors.organizationId, context.organizationId),
      eq(instructors.isActive, true),
    )).limit(1),
    db.select({
      id: courseTemplates.id, name: courseTemplates.name, totalLessons: courseTemplates.totalLessons,
      priceAmount: courseTemplates.priceAmount, currency: courseTemplates.currency,
    }).from(courseTemplates).where(and(
      eq(courseTemplates.id, courseTemplateId), eq(courseTemplates.organizationId, context.organizationId),
      eq(courseTemplates.isActive, true),
    )).limit(1),
  ]);
  if (!student[0]) return error("Учня не знайдено.", 404);
  if (!instructor[0]) return error("Активного інструктора не знайдено.", 404);
  if (!template[0]) return error("Активний шаблон курсу не знайдено.", 404);

  const enrollment = await db.transaction(async (tx) => {
    // Serialize course enrollment per student so concurrent requests cannot
    // create two active courses for the same student in this school.
    const [lockedStudent] = await tx.select({ id: students.id }).from(students).where(and(
      eq(students.id, studentId), eq(students.organizationId, context.organizationId),
      eq(students.status, "active"), isNull(students.deletedAt),
    )).limit(1).for("update");
    if (!lockedStudent) return { error: "Учня не знайдено.", status: 404 as const };

    const [existingActiveCourse] = await tx.select({
      id: studentCourses.id, name: studentCourses.nameSnapshot,
    }).from(studentCourses).where(and(
      eq(studentCourses.organizationId, context.organizationId),
      eq(studentCourses.studentId, studentId),
      eq(studentCourses.status, "active"),
    )).limit(1).for("update");
    if (existingActiveCourse) {
      return {
        error: `Учень уже має активний курс «${existingActiveCourse.name}». Спочатку завершіть або закрийте його.`,
        status: 409 as const,
      };
    }

    const [created] = await tx.insert(studentCourses).values({
      organizationId: context.organizationId,
      studentId, instructorId, courseTemplateId,
      nameSnapshot: template[0].name,
      totalLessons: template[0].totalLessons,
      completedLessons: 0,
      paidLessons: 0,
      priceAmount: template[0].priceAmount,
      currency: template[0].currency,
      startedOn,
      status: "active",
    }).returning({
      id: studentCourses.id, studentId: studentCourses.studentId, instructorId: studentCourses.instructorId,
      name: studentCourses.nameSnapshot, totalLessons: studentCourses.totalLessons,
      completedLessons: studentCourses.completedLessons, paidLessons: studentCourses.paidLessons,
      priceAmount: studentCourses.priceAmount, currency: studentCourses.currency,
    });
    return { course: created };
  });
  if ("error" in enrollment && enrollment.error) return error(enrollment.error, enrollment.status ?? 500);
  if (!("course" in enrollment) || !enrollment.course) return error("Не вдалося призначити курс.", 500);
  return NextResponse.json({ course: enrollment.course }, { status: 201, headers });
}


export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  if (context.role === "instructor" && !context.instructorId) {
    return error("Active instructor profile required", 403);
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const courseId = typeof body.courseId === "string" ? body.courseId : "";
  const action = body.action;
  const alsoPay = body.alsoPay === true;
  if (!UUID.test(courseId) || (action !== "extend" && action !== "close")) {
    return error("Invalid course action", 400);
  }

  const db = getDb();
  try {
    const result = await db.transaction(async (tx) => {
      const conditions = [
        eq(studentCourses.id, courseId),
        eq(studentCourses.organizationId, context.organizationId),
      ];
      if (context.role === "instructor") conditions.push(eq(studentCourses.instructorId, context.instructorId!));

      const [course] = await tx.select({
        id: studentCourses.id,
        totalLessons: studentCourses.totalLessons,
        paidLessons: studentCourses.paidLessons,
        isClosed: studentCourses.isClosed,
        status: studentCourses.status,
      }).from(studentCourses).where(and(...conditions)).limit(1).for("update");

      if (!course) return { error: "Course not found", status: 404 as const };
      if (course.status === "cancelled") return { error: "Cancelled courses cannot be changed", status: 409 as const };

      if (action === "close") {
        if (course.isClosed) return { error: "Course is already closed", status: 409 as const };
        const [updated] = await tx.update(studentCourses).set({
          isClosed: true,
          status: "completed",
          completedAt: new Date(),
          updatedAt: new Date(),
        }).where(and(
          eq(studentCourses.id, course.id),
          eq(studentCourses.organizationId, context.organizationId),
        )).returning({
          id: studentCourses.id,
          totalLessons: studentCourses.totalLessons,
          paidLessons: studentCourses.paidLessons,
          status: studentCourses.status,
          isClosed: studentCourses.isClosed,
        });
        return { course: updated };
      }

      if (course.isClosed) return { error: "Closed courses cannot be extended", status: 409 as const };
      const nextTotal = course.totalLessons + 1;
      const [updated] = await tx.update(studentCourses).set({
        totalLessons: sql`${studentCourses.totalLessons} + 1`,
        paidLessons: alsoPay ? sql`${studentCourses.paidLessons} + 1` : studentCourses.paidLessons,
        status: "active",
        completedAt: null,
        updatedAt: new Date(),
      }).where(and(
        eq(studentCourses.id, course.id),
        eq(studentCourses.organizationId, context.organizationId),
      )).returning({
        id: studentCourses.id,
        totalLessons: studentCourses.totalLessons,
        paidLessons: studentCourses.paidLessons,
        status: studentCourses.status,
        isClosed: studentCourses.isClosed,
      });

      await tx.update(lessons).set({
        courseTotalSnapshot: nextTotal,
        updatedAt: new Date(),
      }).where(and(
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.studentCourseId, course.id),
        isNull(lessons.deletedAt),
      ));
      return { course: updated };
    });

    if ("error" in result && result.error) return error(result.error, result.status ?? 500);
    return NextResponse.json({ course: result.course }, { headers });
  } catch {
    return error("Не вдалося оновити курс. Спробуйте ще раз.", 500);
  }
}
