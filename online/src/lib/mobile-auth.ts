import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_ISSUER = "instructor-pro";
const TOKEN_AUDIENCE = "instructor-pro-mobile";
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

type MobileTokenPayload = {
  iss: typeof TOKEN_ISSUER;
  aud: typeof TOKEN_AUDIENCE;
  sub: string;
  email: string;
  iat: number;
  exp: number;
};

function getSigningSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Mobile authentication signing secret is not configured");
  }
  return secret;
}

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function signature(input: string): Buffer {
  return createHmac("sha256", getSigningSecret()).update(input).digest();
}

export function issueMobileAccessToken(input: { userId: string; email: string }) {
  const now = Math.floor(Date.now() / 1000);
  const payload: MobileTokenPayload = {
    iss: TOKEN_ISSUER,
    aud: TOKEN_AUDIENCE,
    sub: input.userId,
    email: input.email.trim().toLowerCase(),
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  const token = `${unsigned}.${signature(unsigned).toString("base64url")}`;
  return { token, expiresAt: new Date(payload.exp * 1000).toISOString() };
}

export function verifyMobileAccessToken(token: string): MobileTokenPayload | null {
  if (!token || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const unsigned = `${parts[0]}.${parts[1]}`;
  let supplied: Buffer;
  let header: unknown;
  let payload: MobileTokenPayload;
  try {
    supplied = Buffer.from(parts[2], "base64url");
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as MobileTokenPayload;
  } catch {
    return null;
  }

  if (!header || typeof header !== "object" || (header as { alg?: unknown }).alg !== "HS256") return null;
  const expected = signature(unsigned);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

  const now = Math.floor(Date.now() / 1000);
  if (
    payload.iss !== TOKEN_ISSUER ||
    payload.aud !== TOKEN_AUDIENCE ||
    typeof payload.sub !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.sub) ||
    typeof payload.email !== "string" ||
    !payload.email ||
    !Number.isInteger(payload.exp) ||
    payload.exp <= now ||
    !Number.isInteger(payload.iat) ||
    payload.iat > now + 60
  ) return null;

  return payload;
}

export const MOBILE_ACCESS_TOKEN_TTL_SECONDS = TOKEN_TTL_SECONDS;
