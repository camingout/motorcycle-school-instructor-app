import assert from "node:assert/strict";
import test from "node:test";
import {
  GOOGLE_CALENDAR_CALLBACK_PATH,
  GOOGLE_CALENDAR_OAUTH_SCOPES,
  buildGoogleAuthorizationUrl,
} from "../src/lib/google-calendar/oauth-url.ts";

const parameters = {
  state: "a".repeat(43),
  stateHash: "b".repeat(64),
  codeVerifier: "c".repeat(43),
  codeChallenge: "d".repeat(43),
  expiresAt: new Date(Date.now() + 60_000),
};

test("builds a Google authorization URL with fixed callback and required scopes", () => {
  const result = new URL(buildGoogleAuthorizationUrl({
    clientId: "client-id",
    applicationUrl: "https://instructor.example",
    parameters,
  }));

  assert.equal(result.origin, "https://accounts.google.com");
  assert.equal(result.pathname, "/o/oauth2/v2/auth");
  assert.equal(result.searchParams.get("client_id"), "client-id");
  assert.equal(
    result.searchParams.get("redirect_uri"),
    `https://instructor.example${GOOGLE_CALENDAR_CALLBACK_PATH}`,
  );
  assert.equal(result.searchParams.get("state"), parameters.state);
  assert.equal(result.searchParams.get("nonce"), parameters.state);
  assert.equal(result.searchParams.get("code_challenge"), parameters.codeChallenge);
  assert.equal(result.searchParams.get("code_challenge_method"), "S256");
  assert.equal(result.searchParams.get("response_type"), "code");
  assert.equal(result.searchParams.get("access_type"), "offline");
  assert.deepEqual(
    result.searchParams.get("scope")?.split(" "),
    [...GOOGLE_CALENDAR_OAUTH_SCOPES],
  );
});

test("allows HTTP only for localhost development", () => {
  assert.doesNotThrow(() => buildGoogleAuthorizationUrl({
    clientId: "client-id",
    applicationUrl: "http://localhost:3000",
    parameters,
  }));
  assert.throws(() => buildGoogleAuthorizationUrl({
    clientId: "client-id",
    applicationUrl: "http://instructor.example",
    parameters,
  }));
});

test("rejects untrusted application URL components and missing client ID", () => {
  for (const applicationUrl of [
    "https://user:pass@instructor.example",
    "https://instructor.example/any?host=attacker",
    "https://instructor.example/#fragment",
    "https://instructor.example.evil.test",
  ]) {
    assert.throws(() => buildGoogleAuthorizationUrl({
      clientId: "client-id",
      applicationUrl,
      parameters,
    }));
  }

  assert.throws(() => buildGoogleAuthorizationUrl({
    clientId: " ",
    applicationUrl: "https://instructor.example",
    parameters,
  }));
});
