import "server-only";

import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";

type QueueDb = Pick<ReturnType<typeof getDb>, "select" | "insert">;
import { googleCalendarConnections, lessonCalendarSync } from "@/lib/db/schema";

/** Queue one desired lesson state for every active, configured instructor calendar. */
export async function enqueueLessonCalendarSync(input: {
  organizationId: string;
  instructorId: string;
  lessonId: string;
  desiredAction: "upsert" | "delete";
}, db: QueueDb = getDb()) {
  const connections = await db.select({
    id: googleCalendarConnections.id,
  }).from(googleCalendarConnections).where(and(
    eq(googleCalendarConnections.organizationId, input.organizationId),
    eq(googleCalendarConnections.instructorId, input.instructorId),
    eq(googleCalendarConnections.provider, "google"),
    eq(googleCalendarConnections.status, "active"),
    isNotNull(googleCalendarConnections.calendarId),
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
        attemptCount: 0,
        nextAttemptAt: new Date(),
        lastErrorCode: null,
        updatedAt: new Date(),
      },
    });
  }
  return connections.length;
}
