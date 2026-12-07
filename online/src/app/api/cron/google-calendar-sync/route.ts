import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { and, asc, eq, isNull, isNotNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { googleCalendarConnections, lessonCalendarSync, lessons, organizations, organizationMembers, instructors, students } from "@/lib/db/schema";
import { getActiveGoogleCalendarConnection } from "@/lib/google-calendar/connection-storage";
import { googleCalendarEventId } from "@/lib/google-calendar/google-calendar-event-id";
import { deleteGoogleCalendarLessonEvent, GoogleCalendarProviderError, refreshGoogleAccessToken, upsertGoogleCalendarLessonEvent } from "@/lib/google-calendar/google-calendar-api";
import type { GoogleCalendarInstructorScope } from "@/lib/google-calendar/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  if (!secret || !match) return false;
  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return NextResponse.json({ error: "Google Calendar is not configured" }, { status: 503, headers });

  const db = getDb();
  const now = new Date();
  // Only active, self-authorized connections with a selected calendar and a live tenant/instructor are eligible.
  const due = await db.select({
    syncId: lessonCalendarSync.id, queueUpdatedAt: lessonCalendarSync.updatedAt,
    connectionId: lessonCalendarSync.connectionId,
    organizationId: lessonCalendarSync.organizationId, instructorId: lessonCalendarSync.instructorId,
    userId: googleCalendarConnections.authorizedByUserId,
  }).from(lessonCalendarSync)
    .innerJoin(googleCalendarConnections, and(
      eq(googleCalendarConnections.id, lessonCalendarSync.connectionId),
      eq(googleCalendarConnections.organizationId, lessonCalendarSync.organizationId),
      eq(googleCalendarConnections.instructorId, lessonCalendarSync.instructorId),
      eq(googleCalendarConnections.status, "active"), isNotNull(googleCalendarConnections.calendarId),
    ))
    .innerJoin(organizationMembers, and(
      eq(organizationMembers.organizationId, lessonCalendarSync.organizationId),
      eq(organizationMembers.userId, googleCalendarConnections.authorizedByUserId),
      eq(organizationMembers.status, "active"),
    ))
    .innerJoin(instructors, and(
      eq(instructors.organizationId, lessonCalendarSync.organizationId),
      eq(instructors.id, lessonCalendarSync.instructorId),
      eq(instructors.userId, googleCalendarConnections.authorizedByUserId),
      eq(instructors.isActive, true),
    ))
    .innerJoin(organizations, and(eq(organizations.id, lessonCalendarSync.organizationId), isNull(organizations.deletedAt)))
    .where(and(
      eq(lessonCalendarSync.syncStatus, "pending"),
      or(isNull(lessonCalendarSync.nextAttemptAt), lte(lessonCalendarSync.nextAttemptAt, now)),
    )).orderBy(asc(lessonCalendarSync.createdAt)).limit(40);

  const groups = new Map<string, typeof due>();
  for (const item of due) {
    const group = groups.get(item.connectionId) ?? [];
    group.push(item); groups.set(item.connectionId, group);
  }
  let processed = 0, synced = 0, failed = 0, skipped = 0;

  const groupEntries = Array.from(groups.entries());
  for (let groupIndex = 0; groupIndex < groupEntries.length; groupIndex += 1) {
    const [connectionId, items] = groupEntries[groupIndex];
    const first = items[0];
    const scope: GoogleCalendarInstructorScope = { userId: first.userId, organizationId: first.organizationId, instructorId: first.instructorId };
    let stored;
    try { stored = await getActiveGoogleCalendarConnection(scope); }
    catch {
      const retryAt = new Date(Date.now() + 5 * 60_000);
      for (const candidate of items) {
        await db.update(lessonCalendarSync).set({
          nextAttemptAt: retryAt, lastErrorCode: "connection_unavailable", updatedAt: new Date(),
        }).where(and(eq(lessonCalendarSync.id, candidate.syncId), eq(lessonCalendarSync.syncStatus, "pending"), eq(lessonCalendarSync.updatedAt, candidate.queueUpdatedAt)));
      }
      failed += items.length;
      continue;
    }
    if (!stored || stored.connection.id !== connectionId || !stored.connection.calendarId) {
      const retryAt = new Date(Date.now() + 5 * 60_000);
      for (const candidate of items) {
        await db.update(lessonCalendarSync).set({
          nextAttemptAt: retryAt, lastErrorCode: "connection_unavailable", updatedAt: new Date(),
        }).where(and(eq(lessonCalendarSync.id, candidate.syncId), eq(lessonCalendarSync.syncStatus, "pending"), eq(lessonCalendarSync.updatedAt, candidate.queueUpdatedAt)));
      }
      skipped += items.length;
      continue;
    }

    let accessToken: string;
    try { accessToken = await refreshGoogleAccessToken({ refreshToken: stored.refreshToken, clientId, clientSecret }); }
    catch (cause) {
      const invalidGrant = cause instanceof GoogleCalendarProviderError && cause.code === "invalid_grant";
      if (invalidGrant) {
        await db.update(googleCalendarConnections).set({ status: "reauthorization_required", updatedAt: new Date() }).where(eq(googleCalendarConnections.id, connectionId));
      } else {
        const retryAt = new Date(Date.now() + 5 * 60_000);
        for (const candidate of items) {
          await db.update(lessonCalendarSync).set({
            nextAttemptAt: retryAt,
            lastErrorCode: cause instanceof GoogleCalendarProviderError ? cause.code.slice(0, 120) : "token_refresh_error",
            updatedAt: new Date(),
          }).where(and(eq(lessonCalendarSync.id, candidate.syncId), eq(lessonCalendarSync.syncStatus, "pending"), eq(lessonCalendarSync.updatedAt, candidate.queueUpdatedAt)));
        }
      }
      failed += items.length; continue;
    }

    for (const candidate of items) {
      const [item] = await db.select({
        syncId: lessonCalendarSync.id, queueUpdatedAt: lessonCalendarSync.updatedAt,
        providerEventId: lessonCalendarSync.providerEventId, desiredAction: lessonCalendarSync.desiredAction,
        attemptCount: lessonCalendarSync.attemptCount,
        lessonId: lessons.id, lessonTypeName: lessons.lessonTypeNameSnapshot, courseName: lessons.courseNameSnapshot,
        lessonNumber: lessons.lessonNumber, courseTotal: lessons.courseTotalSnapshot, startsAt: lessons.startsAt,
        endsAt: lessons.endsAt, status: lessons.status, notes: lessons.notes, deletedAt: lessons.deletedAt,
        studentName: students.fullName, timezone: organizations.timezone,
      }).from(lessonCalendarSync)
        .innerJoin(lessons, and(eq(lessons.id, lessonCalendarSync.lessonId), eq(lessons.organizationId, lessonCalendarSync.organizationId)))
        .innerJoin(students, and(eq(students.id, lessons.studentId), eq(students.organizationId, lessons.organizationId)))
        .innerJoin(organizations, and(eq(organizations.id, lessonCalendarSync.organizationId), isNull(organizations.deletedAt)))
        .where(and(eq(lessonCalendarSync.id, candidate.syncId), eq(lessonCalendarSync.syncStatus, "pending"), eq(lessonCalendarSync.updatedAt, candidate.queueUpdatedAt)));
      if (!item) { skipped += 1; continue; }

      const claimAt = new Date();
      const leaseUntil = new Date(claimAt.getTime() + 2 * 60_000);
      const [claimed] = await db.update(lessonCalendarSync).set({
        attemptCount: sql`${lessonCalendarSync.attemptCount} + 1`, nextAttemptAt: leaseUntil, updatedAt: claimAt,
      }).where(and(eq(lessonCalendarSync.id, item.syncId), eq(lessonCalendarSync.syncStatus, "pending"),
        eq(lessonCalendarSync.updatedAt, item.queueUpdatedAt),
        or(isNull(lessonCalendarSync.nextAttemptAt), lte(lessonCalendarSync.nextAttemptAt, claimAt))))
        .returning({ id: lessonCalendarSync.id, attemptCount: lessonCalendarSync.attemptCount });
      if (!claimed) { skipped += 1; continue; }
      processed += 1;

      try {
        const shouldDelete = item.desiredAction === "delete" || item.deletedAt !== null || item.status === "cancelled";
        let providerEventId = item.providerEventId;
        if (shouldDelete) {
          if (providerEventId) await deleteGoogleCalendarLessonEvent({ accessToken, calendarId: stored.connection.calendarId, eventId: providerEventId, ownership: { organizationId: first.organizationId, lessonId: item.lessonId, connectionId } });
          providerEventId = null;
        } else {
          const courseLabel = item.courseName && item.lessonNumber && item.courseTotal ? `\nКурс: ${item.courseName} (${item.lessonNumber}/${item.courseTotal})` : "";
          const description = [`Учень: ${item.studentName}`, `Тип: ${item.lessonTypeName}`, `Статус: ${item.status}`, item.notes ? `Примітка: ${item.notes}` : "", courseLabel].filter(Boolean).join("\n");
          providerEventId = await upsertGoogleCalendarLessonEvent({
            accessToken, calendarId: stored.connection.calendarId, eventId: providerEventId,
            idempotencyKey: googleCalendarEventId(item.syncId),
            ownership: { organizationId: first.organizationId, lessonId: item.lessonId, connectionId },
            event: { summary: `${item.studentName} — ${item.lessonTypeName}`, description, startsAt: item.startsAt, endsAt: item.endsAt, timeZone: item.timezone },
          });
        }
        const [completed] = await db.update(lessonCalendarSync).set({ providerEventId, syncStatus: "synced", nextAttemptAt: null, lastErrorCode: null, lastSyncedAt: new Date(), updatedAt: new Date() }).where(and(
          eq(lessonCalendarSync.id, item.syncId), eq(lessonCalendarSync.syncStatus, "pending"),
          eq(lessonCalendarSync.attemptCount, claimed.attemptCount), eq(lessonCalendarSync.updatedAt, claimAt),
          eq(lessonCalendarSync.nextAttemptAt, leaseUntil),
        )).returning({ id: lessonCalendarSync.id });
        if (completed) synced += 1;
        else skipped += 1;
      } catch (cause) {
        const retryable = cause instanceof GoogleCalendarProviderError ? cause.retryable : true;
        const code = cause instanceof GoogleCalendarProviderError ? cause.code.slice(0, 120) : "sync_error";
        const delayMinutes = Math.min(360, 2 ** Math.min(claimed.attemptCount, 8));
        const [recordedFailure] = await db.update(lessonCalendarSync).set({ syncStatus: retryable ? "pending" : "failed", nextAttemptAt: retryable ? new Date(Date.now() + delayMinutes * 60_000) : null, lastErrorCode: code, updatedAt: new Date() }).where(and(
          eq(lessonCalendarSync.id, item.syncId), eq(lessonCalendarSync.syncStatus, "pending"),
          eq(lessonCalendarSync.attemptCount, claimed.attemptCount), eq(lessonCalendarSync.updatedAt, claimAt),
          eq(lessonCalendarSync.nextAttemptAt, leaseUntil),
        )).returning({ id: lessonCalendarSync.id });
        if (recordedFailure) failed += 1;
        else skipped += 1;
      }
    }
  }
  return NextResponse.json({ processed, synced, failed, skipped }, { headers });
}
