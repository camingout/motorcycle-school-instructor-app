import { NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, lessonTimeChangeNotifications, lessons, students, users } from "@/lib/db/schema";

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

export async function GET(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  const rows = await getDb().select({
    id: lessonTimeChangeNotifications.id,
    lessonId: lessonTimeChangeNotifications.lessonId,
    instructorId: lessonTimeChangeNotifications.instructorId,
    changedByRole: lessonTimeChangeNotifications.changedByRole,
    previousStartsAt: lessonTimeChangeNotifications.previousStartsAt,
    previousEndsAt: lessonTimeChangeNotifications.previousEndsAt,
    newStartsAt: lessonTimeChangeNotifications.newStartsAt,
    newEndsAt: lessonTimeChangeNotifications.newEndsAt,
    createdAt: lessonTimeChangeNotifications.createdAt,
    readAt: lessonTimeChangeNotifications.readAt,
    studentName: students.fullName,
    instructorName: instructors.displayName,
    lessonTypeName: lessons.lessonTypeNameSnapshot,
    changedByName: users.fullName,
    changedByEmail: users.email,
  }).from(lessonTimeChangeNotifications)
    .innerJoin(lessons, and(
      eq(lessons.id, lessonTimeChangeNotifications.lessonId),
      eq(lessons.organizationId, lessonTimeChangeNotifications.organizationId),
    ))
    .innerJoin(students, and(
      eq(students.id, lessonTimeChangeNotifications.studentId),
      eq(students.organizationId, lessonTimeChangeNotifications.organizationId),
    ))
    .innerJoin(instructors, and(
      eq(instructors.id, lessonTimeChangeNotifications.instructorId),
      eq(instructors.organizationId, lessonTimeChangeNotifications.organizationId),
    ))
    .innerJoin(users, eq(users.id, lessonTimeChangeNotifications.changedByUserId))
    .where(and(
      eq(lessonTimeChangeNotifications.organizationId, context.organizationId),
      eq(lessonTimeChangeNotifications.recipientUserId, context.userId),
    ))
    .orderBy(desc(lessonTimeChangeNotifications.createdAt))
    .limit(50);
  return NextResponse.json({
    notifications: rows,
    unreadCount: rows.filter(row => row.readAt === null).length,
  }, { headers });
}

export async function POST(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (!isMobileBearer && !sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  let body: { ids?: unknown; markAllRead?: unknown };
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const base = and(
    eq(lessonTimeChangeNotifications.organizationId, context.organizationId),
    eq(lessonTimeChangeNotifications.recipientUserId, context.userId),
    isNull(lessonTimeChangeNotifications.readAt),
  );
  const now = new Date();
  if (body.markAllRead === true) {
    await getDb().update(lessonTimeChangeNotifications).set({ readAt: now }).where(base);
    return NextResponse.json({ updated: true }, { headers });
  }
  if (!Array.isArray(body.ids) || body.ids.length === 0 ||
      body.ids.some(id => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))) {
    return error("Provide notification IDs or markAllRead", 400);
  }
  await getDb().update(lessonTimeChangeNotifications).set({ readAt: now }).where(and(
    base,
    inArray(lessonTimeChangeNotifications.id, body.ids as string[]),
  ));
  return NextResponse.json({ updated: true }, { headers });
}
