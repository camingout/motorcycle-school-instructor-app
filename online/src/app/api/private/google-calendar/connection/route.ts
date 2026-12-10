import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { googleCalendarConnections, lessonCalendarSync } from "@/lib/db/schema";
import { resolveGoogleCalendarInstructorScope } from "@/lib/google-calendar/authorization";
import { getActiveGoogleCalendarConnection } from "@/lib/google-calendar/connection-storage";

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

/** Disconnects only the authenticated user's own instructor connection. */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return error("Unauthorized", 401);

  const context = await getCurrentOrganizationContext();
  if (!context || context.userId !== session.user.id) return error("Active organization required", 403);
  const scope = resolveGoogleCalendarInstructorScope(context);
  if (!scope) return error("Active instructor profile required", 403);

  const db = getDb();
  const [connection] = await db.select({
    id: googleCalendarConnections.id,
    status: googleCalendarConnections.status,
  }).from(googleCalendarConnections).where(and(
    eq(googleCalendarConnections.organizationId, scope.organizationId),
    eq(googleCalendarConnections.instructorId, scope.instructorId),
    eq(googleCalendarConnections.authorizedByUserId, scope.userId),
    eq(googleCalendarConnections.provider, "google"),
  )).limit(1);

  if (!connection || connection.status === "disconnected") {
    return NextResponse.json({ disconnected: true, providerRevocation: "not_required" }, { headers });
  }

  let providerRevocation: "succeeded" | "failed" | "not_attempted" = "not_attempted";
  try {
    const stored = await getActiveGoogleCalendarConnection(scope);
    if (stored) {
      const response = await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: stored.refreshToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      providerRevocation = response.ok ? "succeeded" : "failed";
    }
  } catch {
    // Local disconnect must still complete if Google's revocation endpoint is unavailable.
    providerRevocation = "failed";
  }

  await db.transaction(async (tx) => {
    await tx.update(googleCalendarConnections).set({
      status: "disconnected",
      refreshTokenCiphertext: "revoked",
      calendarId: null,
      calendarSummary: null,
      updatedAt: new Date(),
    }).where(and(
      eq(googleCalendarConnections.id, connection.id),
      eq(googleCalendarConnections.organizationId, scope.organizationId),
      eq(googleCalendarConnections.instructorId, scope.instructorId),
      eq(googleCalendarConnections.authorizedByUserId, scope.userId),
    ));

    await tx.update(lessonCalendarSync).set({
      syncStatus: "failed",
      nextAttemptAt: null,
      lastErrorCode: "connection_disconnected",
      updatedAt: new Date(),
    }).where(and(
      eq(lessonCalendarSync.connectionId, connection.id),
      inArray(lessonCalendarSync.syncStatus, ["pending", "synced"]),
    ));
  });

  return NextResponse.json({ disconnected: true, providerRevocation }, { headers });
}
