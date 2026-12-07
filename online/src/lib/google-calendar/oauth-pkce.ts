import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const STATE_BYTES = 32;
const CODE_VERIFIER_BYTES = 32;
export const GOOGLE_OAUTH_TRANSACTION_TTL_MS = 10 * 60 * 1000;

export type GoogleOAuthParameters = {
  state: string;
  stateHash: string;
  codeVerifier: string;
  codeChallenge: string;
  expiresAt: Date;
};

/** Creates independent, high-entropy OAuth state and PKCE S256 values. */
export function createGoogleOAuthParameters(
  now = Date.now(),
): GoogleOAuthParameters {
  const state = randomBytes(STATE_BYTES).toString("base64url");
  const codeVerifier = randomBytes(CODE_VERIFIER_BYTES).toString("base64url");
  const codeChallenge = createGoogleCodeChallenge(codeVerifier);

  return {
    state,
    stateHash: hashGoogleOAuthState(state),
    codeVerifier,
    codeChallenge,
    expiresAt: new Date(now + GOOGLE_OAUTH_TRANSACTION_TTL_MS),
  };
}

/** Store this hash, rather than the raw state, in the server-side transaction record. */
export function hashGoogleOAuthState(state: string): string {
  if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state)) {
    throw new Error("Malformed Google OAuth state");
  }
  return createHash("sha256").update(state, "utf8").digest("hex");
}

/** PKCE S256: BASE64URL-ENCODE(SHA256(ASCII(code_verifier))). */
export function createGoogleCodeChallenge(codeVerifier: string): string {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)) {
    throw new Error("Malformed Google OAuth PKCE verifier");
  }
  return createHash("sha256").update(codeVerifier, "ascii").digest("base64url");
}

/** Compare state values without leaking the first differing byte via timing. */
export function verifyGoogleOAuthState(
  receivedState: string,
  expectedState: string,
): boolean {
  if (
    !receivedState ||
    !expectedState ||
    !/^[A-Za-z0-9_-]{43}$/.test(receivedState) ||
    !/^[A-Za-z0-9_-]{43}$/.test(expectedState)
  ) return false;

  const received = Buffer.from(receivedState, "utf8");
  const expected = Buffer.from(expectedState, "utf8");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function isGoogleOAuthTransactionExpired(
  expiresAt: Date | number,
  now = Date.now(),
): boolean {
  const expiry = expiresAt instanceof Date ? expiresAt.getTime() : expiresAt;
  return !Number.isFinite(expiry) || expiry <= now;
}
