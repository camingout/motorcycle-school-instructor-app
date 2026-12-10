import type { GoogleOAuthParameters } from "./oauth-pkce";

export const GOOGLE_CALENDAR_CALLBACK_PATH =
  "/api/private/google-calendar/callback";
export const GOOGLE_CALENDAR_STATE_COOKIE = "instructor_pro_google_oauth_state";
export const GOOGLE_CALENDAR_OAUTH_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
] as const;

type GoogleAuthorizationUrlInput = {
  clientId: string;
  applicationUrl: string;
  parameters: GoogleOAuthParameters;
};

/**
 * Builds a fixed Google OAuth authorization URL. The callback origin is derived
 * only from the server-configured application URL, never from request headers.
 */
export function buildGoogleAuthorizationUrl({
  clientId,
  applicationUrl,
  parameters,
}: GoogleAuthorizationUrlInput): string {
  if (!clientId.trim()) throw new Error("Google OAuth client ID is not configured");

  const appUrl = new URL(applicationUrl);
  const isLocalHttp =
    appUrl.protocol === "http:" &&
    (appUrl.hostname === "localhost" ||
      appUrl.hostname === "127.0.0.1" ||
      appUrl.hostname === "[::1]");

  if (
    (appUrl.protocol !== "https:" && !isLocalHttp) ||
    appUrl.username ||
    appUrl.password ||
    appUrl.search ||
    appUrl.hash
  ) {
    throw new Error("Application URL must be a trusted HTTPS origin");
  }

  const redirectUri = new URL(GOOGLE_CALENDAR_CALLBACK_PATH, appUrl.origin);
  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri.toString(),
    response_type: "code",
    scope: GOOGLE_CALENDAR_OAUTH_SCOPES.join(" "),
    state: parameters.state,
    nonce: parameters.state,
    code_challenge: parameters.codeChallenge,
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
  }).toString();

  return authorizationUrl.toString();
}
