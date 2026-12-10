import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { and, eq } from "drizzle-orm";
import { authOptions } from "@/lib/auth";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { googleCalendarConnections } from "@/lib/db/schema";
import { resolveGoogleCalendarInstructorScope } from "@/lib/google-calendar/authorization";
import { getActiveGoogleCalendarConnection } from "@/lib/google-calendar/connection-storage";
import {
  GoogleCalendarProviderError,
  listGoogleWritableCalendars,
  refreshGoogleAccessToken,
} from "@/lib/google-calendar/google-calendar-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function privateHeaders() {
  return { "Cache-Control": "private, no-store, max-age=0" };
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: privateHeaders() });
  }

  const context = await getCurrentOrganizationContext();
  if (!context || context.userId !== session.user.id) {
    return NextResponse.json({ error: "Active organization required" }, { status: 403, headers: privateHeaders() });
  }
  const scope = resolveGoogleCalendarInstructorScope(context);
  if (!scope) {
    return NextResponse.json({ error: "Active instructor profile required" }, { status: 403, headers: privateHeaders() });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "Google Calendar is not configured" }, { status: 503, headers: privateHeaders() });
  }

  try {
    const stored = await getActiveGoogleCalendarConnection(scope);
    if (!stored) {
      return NextResponse.json({ error: "Google Calendar is not connected" }, { status: 404, headers: privateHeaders() });
    }

    const accessToken = await refreshGoogleAccessToken({
      refreshToken: stored.refreshToken,
      clientId,
      clientSecret,
    });
    const calendars = await listGoogleWritableCalendars(accessToken);

    return NextResponse.json({
      calendars,
      selectedCalendarId: stored.connection.calendarId,
    }, { headers: privateHeaders() });
  } catch (error) {
    if (error instanceof GoogleCalendarProviderError && error.code === "invalid_grant") {
      await getDb()
        .update(googleCalendarConnections)
        .set({ status: "reauthorization_required", updatedAt: new Date() })
        .where(and(
          eq(googleCalendarConnections.organizationId, scope.organizationId),
          eq(googleCalendarConnections.instructorId, scope.instructorId),
          eq(googleCalendarConnections.authorizedByUserId, scope.userId),
          eq(googleCalendarConnections.provider, "google"),
        ));
    }
    return NextResponse.json({ error: "Could not load Google calendars" }, { status: 502, headers: privateHeaders() });
  }
}
