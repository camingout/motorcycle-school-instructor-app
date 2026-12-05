const {
  STATE_COOKIE, VERIFIER_COOKIE, requiredEnv, sendJson, parseCookies, clearOAuthCookies,
  verifyOAuthState, redisGet, redisSet, encryptRecord, tokenKey,
} = require("../../../server/googleOAuth");
const crypto = require("node:crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "method_not_allowed" });
  const cookies = parseCookies(req);
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  if (!code || !verifyOAuthState(state) || cookies[STATE_COOKIE] !== state || !cookies[VERIFIER_COOKIE]) {
    clearOAuthCookies(res);
    return sendJson(res, 400, { error: "invalid_oauth_callback" });
  }

  let stage = "token_exchange";
  try {
    const body = new URLSearchParams({
      code,
      client_id: requiredEnv("GOOGLE_CLIENT_ID"),
      client_secret: requiredEnv("GOOGLE_CLIENT_SECRET"),
      redirect_uri: requiredEnv("GOOGLE_REDIRECT_URI"),
      grant_type: "authorization_code",
      code_verifier: cookies[VERIFIER_COOKIE],
    });
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const tokenText = await tokenResponse.text();
    let tokens;
    try { tokens = JSON.parse(tokenText); }
    catch { throw new Error("Invalid token endpoint response"); }
    if (!tokenResponse.ok || !tokens.id_token) {
      // Log only Google's non-secret error metadata. Never log the auth code,
      // request body, client secret, ID token, or access/refresh tokens.
      const safeError = typeof tokens.error === "string" ? tokens.error.slice(0, 80) : "unknown_error";
      const safeDescription = typeof tokens.error_description === "string"
        ? tokens.error_description.replace(/[\r\n\t]/g, " ").slice(0, 240)
        : "";
      console.error("[google-oauth] token exchange rejected", {
        httpStatus: tokenResponse.status,
        error: safeError,
        errorDescription: safeDescription,
      });
      clearOAuthCookies(res);
      return sendJson(res, 401, { error: "google_token_exchange_failed" });
    }
    const grantedScopes = String(tokens.scope || "").split(/\s+/);
    if (!grantedScopes.includes("https://www.googleapis.com/auth/calendar.events")) {
      clearOAuthCookies(res);
      return sendJson(res, 403, { error: "calendar_permission_not_granted" });
    }

    const verifyUrl = new URL("https://oauth2.googleapis.com/tokeninfo");
    verifyUrl.searchParams.set("id_token", tokens.id_token);
    stage = "identity_verification";
    const identityResponse = await fetch(verifyUrl);
    const identityText = await identityResponse.text();
    let identity;
    try { identity = JSON.parse(identityText); }
    catch { throw new Error("Invalid identity endpoint response"); }
    if (!identityResponse.ok ||
        identity.aud !== requiredEnv("GOOGLE_CLIENT_ID") ||
        !["accounts.google.com", "https://accounts.google.com"].includes(identity.iss) ||
        identity.email_verified !== "true" ||
        !identity.sub || !identity.email) {
      clearOAuthCookies(res);
      return sendJson(res, 401, { error: "google_identity_verification_failed" });
    }

    const allowedEmail = requiredEnv("GOOGLE_ALLOWED_EMAIL");
    if (identity.email.toLowerCase() !== allowedEmail.toLowerCase()) {
      clearOAuthCookies(res);
      return sendJson(res, 403, { error: "google_account_not_allowed" });
    }

    stage = "redis_read";
    const key = tokenKey(identity.sub);
    const previousRaw = await redisGet(key);
    let previous = null;
    if (previousRaw) {
      try {
        previous = JSON.parse(previousRaw);
      } catch {
        // A malformed legacy record must not block a fresh OAuth connection.
        // Ignore it; a newly issued refresh token will replace it below.
        console.warn("[google-oauth] ignoring malformed stored token record");
        previous = null;
      }
    }
    const refreshToken = tokens.refresh_token || previous?.refresh_token;
    if (!refreshToken) {
      clearOAuthCookies(res);
      return sendJson(res, 400, { error: "missing_refresh_token_reconnect_with_consent" });
    }

    const record = {
      sub: identity.sub,
      email: identity.email,
      refresh_token: refreshToken,
      scope: tokens.scope || previous?.scope || "",
      connected_at: previous?.connected_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    stage = "redis_write";
    await redisSet(key, encryptRecord(record));

    stage = "ticket_creation";
    const ticket = crypto.randomBytes(32).toString("base64url");
    await redisSet(`moto-instructor:google-ticket:${ticket}`, JSON.stringify({
      sub: identity.sub,
      email: identity.email,
    }), 300);

    clearOAuthCookies(res);
    stage = "app_redirect";
    const appRedirect = new URL(requiredEnv("GOOGLE_APP_REDIRECT_URI"));
    if (appRedirect.protocol !== "motoinstructor:") {
      return sendJson(res, 500, { error: "invalid_app_redirect_uri" });
    }
    appRedirect.searchParams.set("ticket", ticket);
    res.statusCode = 302;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Location", appRedirect.toString());
    res.end();
  } catch (error) {
    // Keep diagnostics useful without exposing request credentials.
    console.error("[google-oauth] callback processing failed", {
      stage,
      errorName: error && typeof error.name === "string" ? error.name.slice(0, 80) : "Error",
      ...(Number.isInteger(error && error.httpStatus) ? { httpStatus: error.httpStatus } : {}),
      ...(typeof (error && error.redisError) === "string" ? { redisError: error.redisError } : {}),
      ...(typeof (error && error.envName) === "string" ? { envName: error.envName } : {}),
    });
    clearOAuthCookies(res);
    sendJson(res, 500, { error: "oauth_callback_failed" });
  }
};
