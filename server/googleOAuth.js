const crypto = require("node:crypto");

const GOOGLE_SCOPE = "openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly";
const STATE_COOKIE = "mi_google_oauth_state";
const VERIFIER_COOKIE = "mi_google_oauth_verifier";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    const error = new Error("Required server environment variable is missing");
    error.name = "MissingEnvironmentVariableError";
    error.envName = name;
    throw error;
  }
  return value;
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function methodNotAllowed(res, allowed) {
  res.setHeader("Allow", allowed.join(", "));
  sendJson(res, 405, { error: "method_not_allowed" });
}

function parseCookies(req) {
  const raw = req.headers.cookie || "";
  return Object.fromEntries(raw.split(";").map((part) => {
    const index = part.indexOf("=");
    if (index < 0) return ["", ""];
    return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
  }).filter(([key]) => key));
}

function setCookie(res, name, value, maxAge) {
  const cookie = `${name}=${encodeURIComponent(value)}; Path=/api/google/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
  const current = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", current ? [].concat(current, cookie) : [cookie]);
}

function clearOAuthCookies(res) {
  res.setHeader("Set-Cookie", [
    `${STATE_COOKIE}=; Path=/api/google/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    `${VERIFIER_COOKIE}=; Path=/api/google/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
  ]);
}

function b64url(value) {
  return Buffer.from(value).toString("base64url");
}

function hmac(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest();
}

function safeEqual(a, b) {
  const left = Buffer.from(a || "");
  const right = Buffer.from(b || "");
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function createOAuthState() {
  const payload = b64url(JSON.stringify({ nonce: crypto.randomBytes(24).toString("base64url"), iat: Date.now() }));
  const signature = hmac(payload, requiredEnv("GOOGLE_OAUTH_STATE_SECRET")).toString("base64url");
  return `${payload}.${signature}`;
}

function verifyOAuthState(state) {
  if (!state || typeof state !== "string" || state.length > 1024) return false;
  const [payload, signature, extra] = state.split(".");
  if (!payload || !signature || extra) return false;
  const expected = hmac(payload, requiredEnv("GOOGLE_OAUTH_STATE_SECRET")).toString("base64url");
  if (!safeEqual(signature, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(data.iat) && Date.now() - data.iat >= 0 && Date.now() - data.iat < 10 * 60 * 1000;
  } catch {
    return false;
  }
}

function createCodeVerifier() {
  return crypto.randomBytes(48).toString("base64url");
}

function createCodeChallenge(verifier) {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

async function redisRequest(commandPath, options = {}) {
  const base = requiredEnv("UPSTASH_REDIS_REST_URL").replace(/\/$/, "");
  const response = await fetch(`${base}/${commandPath}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${requiredEnv("UPSTASH_REDIS_REST_TOKEN")}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const responseText = await response.text();
  let data = {};
  try { data = responseText ? JSON.parse(responseText) : {}; }
  catch { data = {}; }
  if (!response.ok || data.error) {
    const error = new Error("Secure token storage request failed");
    error.name = "RedisRequestError";
    error.httpStatus = response.status;
    error.redisError = typeof data.error === "string"
      ? data.error.replace(/[\\r\\n\\t]/g, " ").slice(0, 180)
      : "invalid_redis_response";
    throw error;
  }
  return data.result;
}

async function redisGet(key) {
  return redisRequest(`get/${encodeURIComponent(key)}`);
}

async function redisSet(key, value, ttlSeconds) {
  const suffix = ttlSeconds ? `/EX/${ttlSeconds}` : "";
  return redisRequest(`set/${encodeURIComponent(key)}/${encodeURIComponent(value)}${suffix}`);
}

async function redisGetDel(key) {
  return redisRequest(`getdel/${encodeURIComponent(key)}`);
}

async function redisDel(key) {
  return redisRequest(`del/${encodeURIComponent(key)}`);
}

function encryptionKey() {
  const key = Buffer.from(requiredEnv("GOOGLE_TOKEN_ENCRYPTION_KEY"), "base64");
  if (key.length !== 32) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  return key;
}

function encryptRecord(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

function decryptRecord(value) {
  const input = Buffer.from(value, "base64url");
  if (input.length < 29) throw new Error("Stored credential is invalid");
  const iv = input.subarray(0, 12);
  const tag = input.subarray(12, 28);
  const ciphertext = input.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8"));
}

function signSession(claims) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(JSON.stringify({
    sub: claims.sub,
    email: claims.email,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
    aud: "moto-instructor-api",
  }));
  const content = `${header}.${payload}`;
  const signature = hmac(content, requiredEnv("GOOGLE_SESSION_SECRET")).toString("base64url");
  return `${content}.${signature}`;
}

function verifySession(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer ([A-Za-z0-9._-]+)$/);
  if (!match) return null;
  const parts = match[1].split(".");
  if (parts.length !== 3) return null;
  const content = `${parts[0]}.${parts[1]}`;
  const expected = hmac(content, requiredEnv("GOOGLE_SESSION_SECRET")).toString("base64url");
  if (!safeEqual(parts[2], expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    if (!claims.sub || claims.aud !== "moto-instructor-api" || !Number.isFinite(claims.exp) || claims.exp <= now) return null;
    return claims;
  } catch {
    return null;
  }
}

function requireSession(req, res) {
  const session = verifySession(req);
  if (!session) {
    sendJson(res, 401, { error: "unauthorized" });
    return null;
  }
  return session;
}


async function googleAccessToken(account) {
  const body = new URLSearchParams({
    client_id: requiredEnv("GOOGLE_CLIENT_ID"),
    client_secret: requiredEnv("GOOGLE_CLIENT_SECRET"),
    refresh_token: account.refresh_token,
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.access_token !== "string") {
    const error = new Error("Google access token refresh failed");
    error.name = "GoogleTokenRefreshError";
    error.httpStatus = response.status;
    error.googleError = typeof data.error === "string" ? data.error.slice(0, 80) : "unknown_error";
    error.reauthorizationRequired = data.error === "invalid_grant" || response.status === 401;
    throw error;
  }
  if (typeof data.refresh_token === "string" && data.refresh_token) {
    account.refresh_token = data.refresh_token;
    account.updated_at = new Date().toISOString();
    await redisSet(tokenKey(account.sub), encryptRecord(account));
  }
  return data.access_token;
}

async function googleCalendarList(accessToken) {
  const calendars = [];
  let pageToken = "";
  for (let page = 0; page < 10; page += 1) {
    const url = new URL("https://www.googleapis.com/calendar/v3/users/me/calendarList");
    url.searchParams.set("maxResults", "250");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error("Google Calendar list request failed");
      error.name = "GoogleCalendarApiError";
      error.httpStatus = response.status;
      error.googleError = data.error && data.error.errors && data.error.errors[0]
        ? String(data.error.errors[0].reason || "calendar_api_error").slice(0, 80)
        : "calendar_api_error";
      throw error;
    }
    for (const item of Array.isArray(data.items) ? data.items : []) {
      if (typeof item.id === "string" && item.id) {
        calendars.push({
          id: item.id,
          summary: typeof item.summaryOverride === "string" && item.summaryOverride
            ? item.summaryOverride
            : (typeof item.summary === "string" ? item.summary : item.id),
          primary: item.primary === true,
          accessRole: typeof item.accessRole === "string" ? item.accessRole : "reader",
          timeZone: typeof item.timeZone === "string" ? item.timeZone : undefined,
        });
      }
    }
    pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : "";
    if (!pageToken) break;
  }
  return calendars;
}

function tokenKey(sub) {
  return `moto-instructor:google-token:${sub}`;
}

module.exports = {
  GOOGLE_SCOPE,
  STATE_COOKIE,
  VERIFIER_COOKIE,
  requiredEnv,
  sendJson,
  methodNotAllowed,
  parseCookies,
  setCookie,
  clearOAuthCookies,
  createOAuthState,
  verifyOAuthState,
  createCodeVerifier,
  createCodeChallenge,
  redisGet,
  redisSet,
  redisGetDel,
  redisDel,
  encryptRecord,
  decryptRecord,
  signSession,
  requireSession,
  tokenKey,
  googleAccessToken,
  googleCalendarList,
};
