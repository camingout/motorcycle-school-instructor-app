import assert from "node:assert/strict";
import test from "node:test";
import {
  createGoogleTokenInfoRequest,
  describeGoogleTokenRejection,
  getGoogleTokenRemainingSeconds,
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


test("Google token rejection diagnostics expose only bounded upstream error fields", () => {
  assert.deepEqual(
    describeGoogleTokenRejection(400, {
      error: "invalid_token",
      error_description: "Invalid Value",
      access_token: "must-never-be-included",
    }),
    {
      errorCode: "invalid_token",
      errorDescription: "Invalid Value",
      message: "Google rejected the access token (HTTP 400: invalid_token: Invalid Value). Sign in again and retry.",
    },
  );
  const fallback = describeGoogleTokenRejection(503, "unexpected");
  assert.equal(fallback.errorCode, null);
  assert.equal(fallback.errorDescription, null);
  assert.equal(fallback.message, "Google rejected the access token (HTTP 503). Sign in again and retry.");
  assert.equal(describeGoogleTokenRejection(400, { error_description: "x".repeat(200) }).errorDescription?.length, 120);
});
