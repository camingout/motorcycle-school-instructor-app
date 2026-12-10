import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { courseTemplates, instructors, studentCourses, students } from "@/lib/db/schema";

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
  if (context.role !== "owner" && context.role !== "admin") {
    return error("Only school administrators can enroll students in courses", 403);
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const studentId = typeof body.studentId === "string" ? body.studentId : "";
  const instructorId = typeof body.instructorId === "string" ? body.instructorId : "";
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

  const [existingActiveCourse] = await db.select({ id: studentCourses.id }).from(studentCourses).where(and(
    eq(studentCourses.organizationId, context.organizationId),
    eq(studentCourses.studentId, studentId),
    eq(studentCourses.courseTemplateId, courseTemplateId),
    eq(studentCourses.status, "active"),
  )).limit(1);
  if (existingActiveCourse) {
    return error("Учень уже має активний курс за цим шаблоном. Спочатку завершіть або скасуйте попередній курс.", 409);
  }

  const [created] = await db.insert(studentCourses).values({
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
  return NextResponse.json({ course: created }, { status: 201, headers });
}
