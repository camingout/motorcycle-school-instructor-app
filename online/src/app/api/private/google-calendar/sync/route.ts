import { NextResponse } from "next/server";
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { googleCalendarConnections, lessonCalendarSync, lessons, organizations, students } from "@/lib/db/schema";
import { resolveGoogleCalendarInstructorScope } from "@/lib/google-calendar/authorization";
import { getActiveGoogleCalendarConnection } from "@/lib/google-calendar/connection-storage";
import { googleCalendarEventId } from "@/lib/google-calendar/google-calendar-event-id";
import { deleteGoogleCalendarLessonEvent, GoogleCalendarProviderError, refreshGoogleAccessToken, upsertGoogleCalendarLessonEvent } from "@/lib/google-calendar/google-calendar-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
function error(message: string, status: number) { return NextResponse.json({ error: message }, { status, headers }); }
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return error("Unauthorized", 401);
  const context = await getCurrentOrganizationContext();
  if (!context || context.userId !== session.user.id) return error("Active organization required", 403);
  const scope = resolveGoogleCalendarInstructorScope(context);
  if (!scope) return error("Active instructor profile required", 403);

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return error("Google Calendar is not configured", 503);

  const db = getDb();
  const now = new Date();
  const candidates = await db.select({
    syncId: lessonCalendarSync.id, queueUpdatedAt: lessonCalendarSync.updatedAt,
    connectionId: lessonCalendarSync.connectionId, providerEventId: lessonCalendarSync.providerEventId,
    desiredAction: lessonCalendarSync.desiredAction,
    attemptCount: lessonCalendarSync.attemptCount, lessonId: lessons.id,
    lessonTypeName: lessons.lessonTypeNameSnapshot, courseName: lessons.courseNameSnapshot,
    lessonNumber: lessons.lessonNumber, courseTotal: lessons.courseTotalSnapshot,
    startsAt: lessons.startsAt, endsAt: lessons.endsAt, status: lessons.status, notes: lessons.notes,
    deletedAt: lessons.deletedAt, studentName: students.fullName, timezone: organizations.timezone,
  }).from(lessonCalendarSync)
    .innerJoin(lessons, and(eq(lessons.id, lessonCalendarSync.lessonId), eq(lessons.organizationId, lessonCalendarSync.organizationId)))
    .innerJoin(students, and(eq(students.id, lessons.studentId), eq(students.organizationId, lessons.organizationId)))
    .innerJoin(organizations, eq(organizations.id, lessonCalendarSync.organizationId))
    .where(and(
      eq(lessonCalendarSync.organizationId, scope.organizationId),
      eq(lessonCalendarSync.instructorId, scope.instructorId),
      inArray(lessonCalendarSync.syncStatus, ["pending", "failed"]),
      or(isNull(lessonCalendarSync.nextAttemptAt), lte(lessonCalendarSync.nextAttemptAt, now)),
    )).orderBy(asc(lessonCalendarSync.createdAt)).limit(10);

  if (!candidates.length) return NextResponse.json({ processed: 0, synced: 0, failed: 0 }, { headers });
  let stored;
  try { stored = await getActiveGoogleCalendarConnection(scope); }
  catch { return error("Could not access Google Calendar connection", 503); }
  if (!stored || !stored.connection.calendarId) return error("No active Google calendar is selected", 409);
  const selectedConnectionId = stored.connection.id;
  const relevant = candidates.filter(item => item.connectionId === selectedConnectionId);
  if (!relevant.length) return NextResponse.json({ processed: 0, synced: 0, failed: 0 }, { headers });

  let accessToken: string;
  try { accessToken = await refreshGoogleAccessToken({ refreshToken: stored.refreshToken, clientId, clientSecret }); }
  catch (cause) {
    if (cause instanceof GoogleCalendarProviderError && cause.code === "invalid_grant") {
      await db.update(googleCalendarConnections).set({ status: "reauthorization_required", updatedAt: new Date() }).where(eq(googleCalendarConnections.id, selectedConnectionId));
    }
    return error("Could not refresh Google Calendar authorization", 502);
  }

  let synced = 0;
  let failed = 0;
  for (const item of relevant) {
    const claimAt = new Date();
    const leaseUntil = new Date(claimAt.getTime() + 2 * 60_000);
    const [claimed] = await db.update(lessonCalendarSync).set({
      attemptCount: sql`${lessonCalendarSync.attemptCount} + 1`, syncStatus: "pending", nextAttemptAt: leaseUntil, lastErrorCode: null, updatedAt: claimAt,
    }).where(and(
      eq(lessonCalendarSync.id, item.syncId), inArray(lessonCalendarSync.syncStatus, ["pending", "failed"]),
      eq(lessonCalendarSync.updatedAt, item.queueUpdatedAt),
      or(isNull(lessonCalendarSync.nextAttemptAt), lte(lessonCalendarSync.nextAttemptAt, claimAt)),
    )).returning({ id: lessonCalendarSync.id, attemptCount: lessonCalendarSync.attemptCount });
    if (!claimed) continue;

    try {
      const shouldDelete = item.desiredAction === "delete" || item.deletedAt !== null || item.status === "cancelled";
      let providerEventId = item.providerEventId;
      if (shouldDelete) {
        if (providerEventId) await deleteGoogleCalendarLessonEvent({ accessToken, calendarId: stored.connection.calendarId, eventId: providerEventId, ownership: { organizationId: scope.organizationId, lessonId: item.lessonId, connectionId: selectedConnectionId } });
        providerEventId = null;
      } else {
        const courseLabel = item.courseName && item.lessonNumber && item.courseTotal ? `\nКурс: ${item.courseName} (${item.lessonNumber}/${item.courseTotal})` : "";
        const description = [`Учень: ${item.studentName}`, `Тип: ${item.lessonTypeName}`, `Статус: ${item.status}`, item.notes ? `Примітка: ${item.notes}` : "", courseLabel].filter(Boolean).join("\n");
        providerEventId = await upsertGoogleCalendarLessonEvent({
          accessToken, calendarId: stored.connection.calendarId, eventId: providerEventId,
          idempotencyKey: googleCalendarEventId(item.syncId),
          ownership: { organizationId: scope.organizationId, lessonId: item.lessonId, connectionId: selectedConnectionId },
          event: { summary: `${item.studentName} — ${item.lessonTypeName}`, description, startsAt: item.startsAt, endsAt: item.endsAt, timeZone: item.timezone },
        });
      }
      const [completed] = await db.update(lessonCalendarSync).set({
        providerEventId, syncStatus: "synced", nextAttemptAt: null, lastErrorCode: null, lastSyncedAt: new Date(), updatedAt: new Date(),
      }).where(and(
        eq(lessonCalendarSync.id, item.syncId), eq(lessonCalendarSync.syncStatus, "pending"),
        eq(lessonCalendarSync.attemptCount, claimed.attemptCount), eq(lessonCalendarSync.updatedAt, claimAt),
          eq(lessonCalendarSync.nextAttemptAt, leaseUntil),
      )).returning({ id: lessonCalendarSync.id });
      if (completed) synced += 1;
    } catch (cause) {
      const retryable = cause instanceof GoogleCalendarProviderError ? cause.retryable : true;
      const code = cause instanceof GoogleCalendarProviderError ? cause.code.slice(0, 120) : "sync_error";
      const delayMinutes = Math.min(6 * 60, 2 ** Math.min(claimed.attemptCount, 8));
      const [recordedFailure] = await db.update(lessonCalendarSync).set({
        syncStatus: retryable ? "pending" : "failed", nextAttemptAt: retryable ? new Date(Date.now() + delayMinutes * 60_000) : null,
        lastErrorCode: code, updatedAt: new Date(),
      }).where(and(
        eq(lessonCalendarSync.id, item.syncId), eq(lessonCalendarSync.syncStatus, "pending"),
        eq(lessonCalendarSync.attemptCount, claimed.attemptCount), eq(lessonCalendarSync.updatedAt, claimAt),
          eq(lessonCalendarSync.nextAttemptAt, leaseUntil),
      )).returning({ id: lessonCalendarSync.id });
      if (recordedFailure) failed += 1;
    }
  }
  return NextResponse.json({ processed: synced + failed, synced, failed }, { headers });
}
