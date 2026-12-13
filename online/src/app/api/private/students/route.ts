import { NextResponse } from "next/server";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, lessons, schools, students } from "@/lib/db/schema";
import { canEditStudent } from "@/lib/student-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
async function authorizedContext(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return { response: error("Unauthorized", 401) } as const;
  if (context.role === "instructor" && !context.instructorId) {
    return { response: error("Active instructor profile required", 403) } as const;
  }
  if (context.role === "instructor" && !request.headers.get("authorization")?.startsWith("Bearer ")) {
    return { response: error("The school student directory is available only to school administrators", 403) } as const;
  }
  return { context } as const;
}

export async function GET(request: Request) {
  const auth = await authorizedContext(request);
  if ("response" in auth) return auth.response;
  // School students are included only in assigned lesson snapshots, never exposed
  // as a bulk directory that could be imported into the personal Android CRM.
  if (request.headers.get("authorization")?.startsWith("Bearer ")) {
    return NextResponse.json({ students: [] }, { headers });
  }
  const db = getDb();
  const [rows, latestLessons] = await Promise.all([
    db.select({
      id: students.id, fullName: students.fullName, phone: students.phone, email: students.email, telegram: students.telegram,
      createdByRole: students.createdByRole,
      createdByUserId: students.createdByUserId,
      createdByInstructorId: students.createdByInstructorId,
    }).from(students).where(and(
      eq(students.organizationId, auth.context.organizationId),
      eq(students.status, "active"),
      isNull(students.deletedAt),
    )).orderBy(asc(students.fullName)),
    db.selectDistinctOn([lessons.studentId], {
      studentId: lessons.studentId,
      schoolName: lessons.schoolNameSnapshot,
      schoolColor: schools.color,
    }).from(lessons)
      .leftJoin(schools, and(
        eq(schools.organizationId, lessons.organizationId),
        eq(schools.name, lessons.schoolNameSnapshot),
      ))
      .where(and(
        eq(lessons.organizationId, auth.context.organizationId),
        isNull(lessons.deletedAt),
      ))
      .orderBy(asc(lessons.studentId), desc(lessons.startsAt), desc(lessons.createdAt)),
  ]);
  const latestByStudent = new Map<string, { schoolName: string | null; schoolColor: string | null }>();
  for (const lesson of latestLessons) {
    if (!latestByStudent.has(lesson.studentId)) {
      latestByStudent.set(lesson.studentId, {
        schoolName: lesson.schoolName,
        schoolColor: lesson.schoolName ? lesson.schoolColor : null,
      });
    }
  }
  return NextResponse.json({
    students: rows.map(student => ({
      id: student.id,
      fullName: student.fullName,
      phone: student.phone,
      email: student.email,
      telegram: student.telegram,
      canEdit: canEditStudent({
        role: auth.context.role,
        userId: auth.context.userId,
        instructorId: auth.context.instructorId,
      }, student),
      latestSchoolName: latestByStudent.get(student.id)?.schoolName ?? null,
      latestSchoolColor: latestByStudent.get(student.id)?.schoolColor ?? null,
    })),
  }, { headers });
}

export async function POST(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (isMobileBearer) return error("Students in connected schools are managed by school administrators", 403);
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await authorizedContext(request);
  if ("response" in auth) return auth.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const rawTelegram = typeof body.telegram === "string" ? body.telegram.trim() : "";
  const telegramMatch = rawTelegram.match(/^(?:https?:\/\/)?t\.me\/([A-Za-z0-9_]{5,32})\/?$|^@?([A-Za-z0-9_]{5,32})$/i);
  const telegram = rawTelegram ? (telegramMatch ? `@${telegramMatch[1] ?? telegramMatch[2]}` : null) : null;
  if (!fullName || fullName.length > 160 || (phone && !/^\+[1-9]\d{6,14}$/.test(phone)) || email.length > 254 || (rawTelegram && !telegram) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return error("Перевірте ім’я, телефон, Telegram та email учня.", 400);
  }
  const requestedPrimaryInstructorId = body.primaryInstructorId;
  if (requestedPrimaryInstructorId !== undefined && requestedPrimaryInstructorId !== null &&
      (typeof requestedPrimaryInstructorId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestedPrimaryInstructorId))) {
    return error("Invalid instructor", 400);
  }

  let primaryInstructorId: string | null = null;
  if (auth.context.role === "instructor") {
    if (!auth.context.instructorId) return error("Active instructor profile required", 403);
    if (requestedPrimaryInstructorId && requestedPrimaryInstructorId !== auth.context.instructorId) {
      return error("Cannot assign a student to another instructor", 403);
    }
    primaryInstructorId = auth.context.instructorId;
  } else {
    const selectedInstructorId = typeof requestedPrimaryInstructorId === "string"
      ? requestedPrimaryInstructorId
      : auth.context.instructorId;
    if (selectedInstructorId) {
      const [selectedInstructor] = await getDb().select({ id: instructors.id }).from(instructors).where(and(
        eq(instructors.id, selectedInstructorId),
        eq(instructors.organizationId, auth.context.organizationId),
        eq(instructors.isActive, true),
      )).limit(1);
      if (!selectedInstructor) return error("Instructor not found", 404);
      primaryInstructorId = selectedInstructorId;
    }
  }

  const creatorRole = auth.context.role === "instructor" ? "instructor" : "admin";
  const [created] = await getDb().insert(students).values({
    organizationId: auth.context.organizationId,
    primaryInstructorId,
    createdByUserId: auth.context.userId,
    createdByInstructorId: creatorRole === "instructor" ? auth.context.instructorId : null,
    createdByRole: creatorRole,
    fullName, phone: phone || null, email: email || null, telegram,
  }).returning({ id: students.id, fullName: students.fullName, phone: students.phone, telegram: students.telegram });
  return NextResponse.json({ student: created }, { status: 201, headers });
}

export async function PUT(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (isMobileBearer) return error("Students in connected schools are managed by school administrators", 403);
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await authorizedContext(request);
  if ("response" in auth) return auth.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const id = typeof body.id === "string" ? body.id : "";
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const rawTelegram = typeof body.telegram === "string" ? body.telegram.trim() : "";
  const telegramMatch = rawTelegram.match(/^(?:https?:\/\/)?t\.me\/([A-Za-z0-9_]{5,32})\/?$|^@?([A-Za-z0-9_]{5,32})$/i);
  const telegram = rawTelegram ? (telegramMatch ? `@${telegramMatch[1] ?? telegramMatch[2]}` : null) : null;
  if (!id || !fullName || fullName.length > 160 || (phone && !/^\+[1-9]\d{6,14}$/.test(phone)) ||
      email.length > 254 || (rawTelegram && !telegram) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return error("Перевірте ім’я, телефон, Telegram та email учня.", 400);
  }
  const [existing] = await getDb().select({
    id: students.id,
    createdByRole: students.createdByRole,
    createdByUserId: students.createdByUserId,
    createdByInstructorId: students.createdByInstructorId,
  }).from(students).where(and(
    eq(students.id, id),
    eq(students.organizationId, auth.context.organizationId),
    eq(students.status, "active"),
    isNull(students.deletedAt),
  )).limit(1);
  if (!existing) return error("Учня не знайдено.", 404);
  if (!canEditStudent({
    role: auth.context.role,
    userId: auth.context.userId,
    instructorId: auth.context.instructorId,
  }, existing)) {
    return error("Редагувати цю картку може лише її автор або адміністратор мотошколи.", 403);
  }

  const [updated] = await getDb().update(students).set({
    fullName, phone: phone || null, email: email || null, telegram, updatedAt: new Date(),
  }).where(and(
    eq(students.id, id),
    eq(students.organizationId, auth.context.organizationId),
    eq(students.status, "active"),
    isNull(students.deletedAt),
  )).returning({ id: students.id, fullName: students.fullName, phone: students.phone, email: students.email, telegram: students.telegram });
  if (!updated) return error("Учня не знайдено.", 404);
  return NextResponse.json({ student: updated }, { headers });
}
