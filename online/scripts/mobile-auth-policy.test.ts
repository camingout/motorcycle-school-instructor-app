import assert from "node:assert/strict";
import test from "node:test";
import {
  createGoogleTokenInfoRequest,
  getGoogleTokenInfoErrorCode,
  getGoogleTokenRemainingSeconds,
  isGoogleUpstreamTemporaryFailure,
  parseAllowedGoogleClientIds,
  isAllowedGoogleTokenAudience,
  hasInstructorMobileOrganization,
} from "../src/lib/mobile-auth-policy.ts";

test("Google access-token introspection uses Google's documented GET endpoint", () => {
  const request = createGoogleTokenInfoRequest("access-token with symbols");
  const url = new URL(request.url);
  assert.equal(url.origin, "https://oauth2.googleapis.com");
  assert.equal(url.pathname, "/tokeninfo");
  assert.equal(url.searchParams.get("access_token"), "access-token with symbols");
  assert.equal(request.init.method, "GET");
  assert.equal((request.init as RequestInit).body, undefined);
  assert.equal(request.init.cache, "no-store");
});

test("Google upstream throttling and transient failures are treated as temporary", () => {
  for (const status of [408, 425, 429, 500, 502, 503, 599]) {
    assert.equal(isGoogleUpstreamTemporaryFailure(status), true, `status ${status}`);
  }
  for (const status of [200, 400, 401, 403, 404]) {
    assert.equal(isGoogleUpstreamTemporaryFailure(status), false, `status ${status}`);
  }
});

test("Google token introspection errors expose only a safe error code", () => {
  assert.equal(getGoogleTokenInfoErrorCode({ error: "invalid_token" }), "invalid_token");
  assert.equal(getGoogleTokenInfoErrorCode({ error: "invalid token; access_token=secret" }), "unknown");
  assert.equal(getGoogleTokenInfoErrorCode({ error_description: "secret" }), "unknown");
  assert.equal(getGoogleTokenInfoErrorCode(null), "unknown");
});

test("allowed Google client IDs are parsed and normalized", () => {
  assert.deepEqual(parseAllowedGoogleClientIds(" client-a, client-b ,, "), ["client-a", "client-b"]);
  assert.deepEqual(parseAllowedGoogleClientIds(""), []);
  assert.deepEqual(parseAllowedGoogleClientIds(null), []);
});

test("Google token audience is checked against the configured client IDs", () => {
  assert.equal(isAllowedGoogleTokenAudience({ issued_to: "client-a" }, ["client-a"]), true);
  assert.equal(isAllowedGoogleTokenAudience({ audience: "client-b" }, ["client-a", "client-b"]), true);
  assert.equal(isAllowedGoogleTokenAudience({ issued_to: "client-x" }, ["client-a"]), false);
  assert.equal(isAllowedGoogleTokenAudience({}, ["client-a"]), false);
  assert.equal(isAllowedGoogleTokenAudience({}, []), true);
});

test("mobile access requires at least one active instructor profile and supports multiple schools", () => {
  assert.equal(hasInstructorMobileOrganization([]), false);
  assert.equal(hasInstructorMobileOrganization([{ instructorId: null }]), false);
  assert.equal(hasInstructorMobileOrganization([{ instructorId: "instructor-1" }]), true);
  assert.equal(hasInstructorMobileOrganization([
    { instructorId: "instructor-1" },
    { instructorId: "instructor-2" },
  ]), true);
  assert.equal(hasInstructorMobileOrganization([
    { instructorId: null },
    { instructorId: "instructor-2" },
  ]), true);
});

test("Google token expiry accepts expires_in and absolute exp claims", () => {
  assert.equal(getGoogleTokenRemainingSeconds({ expires_in: "120" }, 1000), 120);
  assert.equal(getGoogleTokenRemainingSeconds({ exp: "1120" }, 1000), 120);
  assert.equal(Number.isNaN(getGoogleTokenRemainingSeconds({}, 1000)), true);
});
