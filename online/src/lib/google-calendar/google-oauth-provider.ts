import "server-only";

import { createPublicKey, verify as verifySignature } from "node:crypto";

type GoogleJwk = JsonWebKey & {
  kid?: string;
  use?: string;
};

type GoogleTokenResponse = {
  access_token?: string;
  expires_in?: number;
  id_token?: string;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  error?: string;
};

export type VerifiedGoogleIdentity = {
  subject: string;
  email: string;
};

let cachedKeys: { keys: GoogleJwk[]; expiresAt: number } | undefined;

async function getGoogleSigningKeys(): Promise<GoogleJwk[]> {
  if (cachedKeys && cachedKeys.expiresAt > Date.now()) return cachedKeys.keys;

  const response = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Google signing keys are unavailable");

  const body = await response.json() as { keys?: GoogleJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("Google signing keys response is invalid");
  }

  const cacheControl = response.headers.get("cache-control") ?? "";
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] ?? 300);
  cachedKeys = {
    keys: body.keys,
    expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 3600) * 1000,
  };
  return cachedKeys.keys;
}

function decodeBase64UrlJson(value: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Google ID token payload is invalid");
  }
  return parsed as Record<string, unknown>;
}

/** Verifies Google's signed OpenID Connect ID token against Google's rotating JWKS. */
export async function verifyGoogleIdToken(
  idToken: string,
  expectedAudience: string,
  expectedNonce: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<VerifiedGoogleIdentity> {
  const parts = idToken.split(".");
  if (parts.length !== 3 || !expectedAudience || !expectedNonce) {
    throw new Error("Google ID token is malformed");
  }

  const header = decodeBase64UrlJson(parts[0]);
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Google ID token signing algorithm is not accepted");
  }

  const keys = await getGoogleSigningKeys();
  const jwk = keys.find((key) => key.kid === header.kid && key.kty === "RSA" && key.use === "sig" && (key.alg === undefined || key.alg === "RS256"));
  if (!jwk) throw new Error("Google ID token signing key was not found");

  const publicKey = createPublicKey({ key: jwk as unknown as import("node:crypto").JsonWebKey, format: "jwk" });
  const validSignature = verifySignature(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`, "ascii"),
    publicKey,
    Buffer.from(parts[2], "base64url"),
  );
  if (!validSignature) throw new Error("Google ID token signature is invalid");

  const claims = decodeBase64UrlJson(parts[1]);
  const issuer = claims.iss;
  const audience = claims.aud;
  const audiences = Array.isArray(audience) ? audience : [audience];
  const expiry = claims.exp;
  const issuedAt = claims.iat;
  const notBefore = claims.nbf;
  const authorizedParty = claims.azp;

  if (
    (issuer !== "https://accounts.google.com" && issuer !== "accounts.google.com") ||
    !audiences.includes(expectedAudience) ||
    claims.nonce !== expectedNonce ||
    (audiences.length > 1 && authorizedParty !== expectedAudience) ||
    typeof expiry !== "number" ||
    expiry <= nowSeconds ||
    typeof issuedAt !== "number" ||
    issuedAt > nowSeconds + 60 ||
    (typeof notBefore === "number" && notBefore > nowSeconds + 60) ||
    typeof claims.sub !== "string" ||
    !claims.sub ||
    typeof claims.email !== "string" ||
    !claims.email ||
    claims.email_verified !== true
  ) {
    throw new Error("Google ID token claims are not acceptable");
  }

  return {
    subject: claims.sub,
    email: claims.email.trim().toLowerCase(),
  };
}

export async function exchangeGoogleAuthorizationCode(input: {
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<GoogleTokenResponse> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      code: input.code,
      code_verifier: input.codeVerifier,
      client_id: input.clientId,
      client_secret: input.clientSecret,
      redirect_uri: input.redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const body = await response.json().catch(() => null) as GoogleTokenResponse | null;
  if (!response.ok || !body || typeof body.id_token !== "string") {
    throw new Error("Google authorization code exchange failed");
  }
  return body;
}
