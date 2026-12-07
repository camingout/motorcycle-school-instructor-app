import assert from "node:assert/strict";
import test from "node:test";
import {
  createGoogleCodeChallenge,
  createGoogleOAuthParameters,
  GOOGLE_OAUTH_TRANSACTION_TTL_MS,
  hashGoogleOAuthState,
  isGoogleOAuthTransactionExpired,
  verifyGoogleOAuthState,
} from "../src/lib/google-calendar/oauth-pkce.ts";

test("creates independent high-entropy state and PKCE values", () => {
  const first = createGoogleOAuthParameters(1_000);
  const second = createGoogleOAuthParameters(1_000);

  assert.match(first.state, /^[A-Za-z0-9_-]{43}$/);
  assert.match(first.codeVerifier, /^[A-Za-z0-9_-]{43}$/);
  assert.match(first.codeChallenge, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first.state, second.state);
  assert.notEqual(first.codeVerifier, second.codeVerifier);
  assert.notEqual(first.state, first.codeVerifier);
  assert.equal(first.expiresAt.getTime(), 1_000 + GOOGLE_OAUTH_TRANSACTION_TTL_MS);
});

test("generates the RFC 7636 S256 challenge", () => {
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  assert.equal(
    createGoogleCodeChallenge(verifier),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
});

test("hashes state deterministically for server-side storage", () => {
  const state = createGoogleOAuthParameters().state;
  assert.equal(hashGoogleOAuthState(state), hashGoogleOAuthState(state));
  assert.notEqual(hashGoogleOAuthState(state), state);
});

test("verifies matching state and rejects mismatch or malformed values", () => {
  const state = createGoogleOAuthParameters().state;
  assert.equal(verifyGoogleOAuthState(state, state), true);
  assert.equal(verifyGoogleOAuthState(state, createGoogleOAuthParameters().state), false);
  assert.equal(verifyGoogleOAuthState("", state), false);
  assert.equal(verifyGoogleOAuthState("bad-state", state), false);
});

test("rejects malformed PKCE verifier values", () => {
  assert.throws(() => createGoogleCodeChallenge("short"));
  assert.throws(() => createGoogleCodeChallenge("x".repeat(129)));
});

test("expires OAuth transactions at the expiry boundary", () => {
  const expiresAt = 10_000;
  assert.equal(isGoogleOAuthTransactionExpired(expiresAt, 9_999), false);
  assert.equal(isGoogleOAuthTransactionExpired(expiresAt, 10_000), true);
  assert.equal(isGoogleOAuthTransactionExpired(Number.NaN, 0), true);
});
// CI validation 4
