import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { googleCalendarConnections } from "@/lib/db/schema";
import { resolveGoogleCalendarInstructorScope } from "@/lib/google-calendar/authorization";
import {
  consumeGoogleOAuthTransaction,
} from "@/lib/google-calendar/oauth-transaction-storage";
import {
  GOOGLE_CALENDAR_CALLBACK_PATH,
  GOOGLE_CALENDAR_STATE_COOKIE,
} from "@/lib/google-calendar/oauth-url";
import { hashGoogleOAuthState, verifyGoogleOAuthState } from "@/lib/google-calendar/oauth-pkce";
import {
  exchangeGoogleAuthorizationCode,
  verifyGoogleIdToken,
} from "@/lib/google-calendar/google-oauth-provider";
import {
  encryptGoogleSecret,
  getGoogleTokenEncryptionKey,
} from "@/lib/google-calendar/token-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENCRYPTION_KEY_VERSION = "1";
const SETTINGS_PATH = "/private-test/schedule";

function redirectToSettings(request: Request, result: "connected" | "error") {
  const appUrl = process.env.NEXTAUTH_URL;
  if (!appUrl) return NextResponse.json({ error: "OAuth callback is unavailable" }, { status: 503 });
  const destination = new URL(SETTINGS_PATH, appUrl);
  destination.searchParams.set("googleCalendar", result);
  const response = NextResponse.redirect(destination, 303);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.set(GOOGLE_CALENDAR_STATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: GOOGLE_CALENDAR_CALLBACK_PATH,
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const providerError = url.searchParams.get("error");

  if (providerError || !code || !state) {
    return redirectToSettings(request, "error");
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(GOOGLE_CALENDAR_STATE_COOKIE)?.value;
  if (!expectedState || !verifyGoogleOAuthState(state, expectedState)) {
    return redirectToSettings(request, "error");
  }

  const context = await getCurrentOrganizationContext();
  const scope = resolveGoogleCalendarInstructorScope(context);
  if (!scope || scope.userId !== context?.userId) {
    return redirectToSettings(request, "error");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const applicationUrl = process.env.NEXTAUTH_URL;
  if (!clientId || !clientSecret || !applicationUrl) {
    return redirectToSettings(request, "error");
  }

  try {
    const stateHash = hashGoogleOAuthState(state);
    const transaction = await consumeGoogleOAuthTransaction(scope, stateHash);
    if (!transaction) return redirectToSettings(request, "error");

    const redirectUri = new URL(GOOGLE_CALENDAR_CALLBACK_PATH, new URL(applicationUrl).origin).toString();
    const tokenResponse = await exchangeGoogleAuthorizationCode({
      code,
      codeVerifier: transaction.codeVerifier,
      clientId,
      clientSecret,
      redirectUri,
    });

    if (
      typeof tokenResponse.refresh_token !== "string" ||
      !tokenResponse.refresh_token ||
      typeof tokenResponse.access_token !== "string" ||
      typeof tokenResponse.id_token !== "string" ||
      typeof tokenResponse.scope !== "string" ||
      !tokenResponse.scope.split(" ").includes("https://www.googleapis.com/auth/calendar.events") ||
      !tokenResponse.scope.split(" ").includes("https://www.googleapis.com/auth/calendar.calendarlist.readonly")
    ) {
      return redirectToSettings(request, "error");
    }

    const identity = await verifyGoogleIdToken(tokenResponse.id_token, clientId, state);
    const aad = [
      "google-calendar-refresh-token",
      "v1",
      scope.organizationId,
      scope.instructorId,
      scope.userId,
      identity.subject,
    ].join(":");
    const encryptedRefreshToken = encryptGoogleSecret(
      tokenResponse.refresh_token,
      getGoogleTokenEncryptionKey(ENCRYPTION_KEY_VERSION),
      ENCRYPTION_KEY_VERSION,
      aad,
    );

    await getDb()
      .insert(googleCalendarConnections)
      .values({
        organizationId: scope.organizationId,
        instructorId: scope.instructorId,
        authorizedByUserId: scope.userId,
        provider: "google",
        googleSubject: identity.subject,
        googleEmail: identity.email,
        refreshTokenCiphertext: encryptedRefreshToken,
        encryptionKeyVersion: ENCRYPTION_KEY_VERSION,
        status: "active",
        lastVerifiedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          googleCalendarConnections.organizationId,
          googleCalendarConnections.instructorId,
          googleCalendarConnections.provider,
        ],
        set: {
          authorizedByUserId: scope.userId,
          googleSubject: identity.subject,
          googleEmail: identity.email,
          refreshTokenCiphertext: encryptedRefreshToken,
          encryptionKeyVersion: ENCRYPTION_KEY_VERSION,
          status: "active",
          lastVerifiedAt: new Date(),
          updatedAt: new Date(),
        },
      });

    return redirectToSettings(request, "connected");
  } catch {
    // Never log authorization codes, callback parameters, tokens, or provider payloads.
    return redirectToSettings(request, "error");
  }
}
