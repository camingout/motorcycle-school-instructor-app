import "server-only";

import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { googleCalendarConnections } from "@/lib/db/schema";
import type { GoogleCalendarInstructorScope } from "./authorization";
import { decryptGoogleSecret } from "./token-crypto";

export async function getActiveGoogleCalendarConnection(scope: GoogleCalendarInstructorScope) {
  const [connection] = await getDb()
    .select()
    .from(googleCalendarConnections)
    .where(and(
      eq(googleCalendarConnections.organizationId, scope.organizationId),
      eq(googleCalendarConnections.instructorId, scope.instructorId),
      eq(googleCalendarConnections.authorizedByUserId, scope.userId),
      eq(googleCalendarConnections.provider, "google"),
      eq(googleCalendarConnections.status, "active"),
    ))
    .limit(1);

  if (!connection) return null;

  const aad = [
    "google-calendar-refresh-token",
    `v${connection.encryptionKeyVersion}`,
    scope.organizationId,
    scope.instructorId,
    scope.userId,
    connection.googleSubject,
  ].join(":");

  return {
    connection,
    refreshToken: decryptGoogleSecret(connection.refreshTokenCiphertext, undefined, aad),
  };
}
