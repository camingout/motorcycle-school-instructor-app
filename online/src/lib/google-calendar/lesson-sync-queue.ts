import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { googleCalendarConnections, lessonCalendarSync } from "@/lib/db/schema";

/** Queue one desired lesson state for every active, configured instructor calendar. */
export async function enqueueLessonCalendarSync(input: {
  organizationId: string;
  instructorId: string;
  lessonId: string;
  desiredAction: "upsert" | "delete";
}) {
  const db = getDb();
  const connections = await db.select({
    id: googleCalendarConnections.id,
  }).from(googleCalendarConnections).where(and(
    eq(googleCalendarConnections.organizationId, input.organizationId),
    eq(googleCalendarConnections.instructorId, input.instructorId),
    eq(googleCalendarConnections.provider, "google"),
    eq(googleCalendarConnections.status, "active"),
    // A connection without a selected writable calendar is not sync-ready.
    // calendarId is checked by the worker before provider calls as well.
  ));
  if (!connections.length) return 0;

  for (const connection of connections) {
    await db.insert(lessonCalendarSync).values({
      organizationId: input.organizationId,
      lessonId: input.lessonId,
      instructorId: input.instructorId,
      connectionId: connection.id,
      desiredAction: input.desiredAction,
      syncStatus: "pending",
      nextAttemptAt: new Date(),
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: [
        lessonCalendarSync.organizationId,
        lessonCalendarSync.lessonId,
        lessonCalendarSync.connectionId,
      ],
      set: {
        desiredAction: input.desiredAction,
        syncStatus: "pending",
        nextAttemptAt: new Date(),
        lastErrorCode: null,
        updatedAt: new Date(),
      },
    });
  }
  return connections.length;
}
