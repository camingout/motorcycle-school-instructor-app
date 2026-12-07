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

function hasSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function PUT(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers: privateHeaders() });
  }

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400, headers: privateHeaders() });
  }
  if (!body || typeof body !== "object" || typeof (body as { calendarId?: unknown }).calendarId !== "string") {
    return NextResponse.json({ error: "A calendar ID is required" }, { status: 400, headers: privateHeaders() });
  }
  const calendarId = (body as { calendarId: string }).calendarId.trim();
  if (!calendarId || calendarId.length > 1024) {
    return NextResponse.json({ error: "Invalid calendar ID" }, { status: 400, headers: privateHeaders() });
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
    const selected = calendars.find((calendar) => calendar.id === calendarId);
    if (!selected) {
      return NextResponse.json({ error: "Calendar is not writable or is unavailable" }, { status: 422, headers: privateHeaders() });
    }

    await getDb()
      .update(googleCalendarConnections)
      .set({
        calendarId: selected.id,
        calendarSummary: selected.summary,
        lastVerifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(
        eq(googleCalendarConnections.organizationId, scope.organizationId),
        eq(googleCalendarConnections.instructorId, scope.instructorId),
        eq(googleCalendarConnections.authorizedByUserId, scope.userId),
        eq(googleCalendarConnections.provider, "google"),
        eq(googleCalendarConnections.status, "active"),
      ));

    return NextResponse.json({
      selectedCalendar: {
        id: selected.id,
        summary: selected.summary,
        primary: selected.primary,
      },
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
    return NextResponse.json({ error: "Could not select Google calendar" }, { status: 502, headers: privateHeaders() });
  }
}
