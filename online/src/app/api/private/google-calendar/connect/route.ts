import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { resolveGoogleCalendarInstructorScope } from "@/lib/google-calendar/authorization";
import {
  createGoogleOAuthTransaction,
} from "@/lib/google-calendar/oauth-transaction-storage";
import { createGoogleOAuthParameters } from "@/lib/google-calendar/oauth-pkce";
import {
  GOOGLE_CALENDAR_CALLBACK_PATH,
  GOOGLE_CALENDAR_STATE_COOKIE,
  buildGoogleAuthorizationUrl,
} from "@/lib/google-calendar/oauth-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OAUTH_COOKIE_MAX_AGE_SECONDS = 10 * 60;

function hasSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function privateResponseHeaders() {
  return { "Cache-Control": "private, no-store, max-age=0" };
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403, headers: privateResponseHeaders() },
    );
  }

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: privateResponseHeaders() },
    );
  }

  const context = await getCurrentOrganizationContext();
  if (!context || context.userId !== session.user.id) {
    return NextResponse.json(
      { error: "An active organization must be selected" },
      { status: 403, headers: privateResponseHeaders() },
    );
  }

  const scope = resolveGoogleCalendarInstructorScope(context);
  if (!scope) {
    return NextResponse.json(
      { error: "An active instructor profile is required" },
      { status: 403, headers: privateResponseHeaders() },
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const applicationUrl = process.env.NEXTAUTH_URL;
  if (!clientId || !applicationUrl) {
    return NextResponse.json(
      { error: "Google Calendar connection is not configured" },
      { status: 503, headers: privateResponseHeaders() },
    );
  }

  try {
    const parameters = createGoogleOAuthParameters();
    const authorizationUrl = buildGoogleAuthorizationUrl({
      clientId,
      applicationUrl,
      parameters,
    });

    // Persist first. The callback can only proceed if this one-time transaction
    // exists and the browser returns the matching short-lived state cookie.
    await createGoogleOAuthTransaction(scope, parameters);

    const response = NextResponse.redirect(authorizationUrl, 303);
    response.cookies.set(
      GOOGLE_CALENDAR_STATE_COOKIE,
      parameters.state,
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: GOOGLE_CALENDAR_CALLBACK_PATH,
        maxAge: OAUTH_COOKIE_MAX_AGE_SECONDS,
      },
    );
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    // Do not expose provider configuration, database errors, or state values.
    return NextResponse.json(
      { error: "Could not start Google Calendar connection" },
      { status: 503, headers: privateResponseHeaders() },
    );
  }
}
