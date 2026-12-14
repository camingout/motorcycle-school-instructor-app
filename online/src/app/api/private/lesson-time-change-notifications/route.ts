import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, lessonTimeChangeNotifications, lessons, students, users } from "@/lib/db/schema";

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

export async function GET(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  if (context.role !== "owner" && context.role !== "admin") {
    return NextResponse.json({ notifications: [], unreadCount: 0 }, { headers });
  }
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
      sql.raw("lesson_time_change_notifications.acknowledged_at IS NULL"),
    ))
    .orderBy(desc(lessonTimeChangeNotifications.createdAt))
    .limit(50);
  return NextResponse.json({ notifications: rows, unreadCount: rows.length }, { headers });
}

export async function POST(request: Request) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (!isMobileBearer && !sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized", 401);
  if (context.role !== "owner" && context.role !== "admin") {
    return error("Only organization administrators can acknowledge schedule changes", 403);
  }
  let body: { acknowledgeId?: unknown };
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  if (typeof body.acknowledgeId !== "string" || !UUID.test(body.acknowledgeId)) {
    return error("Provide a valid notification ID", 400);
  }
  const now = new Date().toISOString();
  await getDb().execute(sql.raw(
    "UPDATE lesson_time_change_notifications SET acknowledged_at = '" + now +
    "'::timestamptz, acknowledged_by_user_id = '" + context.userId +
    "'::uuid WHERE id = '" + body.acknowledgeId +
    "'::uuid AND organization_id = '" + context.organizationId +
    "'::uuid AND recipient_user_id = '" + context.userId +
    "'::uuid AND acknowledged_at IS NULL"
  ));
  return NextResponse.json({ acknowledged: true }, { headers });
}
