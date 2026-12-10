import assert from "node:assert/strict";
import test from "node:test";
import {
  createGoogleTokenInfoRequest,
  parseAllowedGoogleClientIds,
  isAllowedGoogleTokenAudience,
  hasInstructorMobileOrganization,
} from "../src/lib/mobile-auth-policy.ts";

test("Google token info request uses the tokeninfo endpoint and POST body", () => {
  const request = createGoogleTokenInfoRequest("access-token");
  assert.equal(request.url, "https://www.googleapis.com/oauth2/v2/tokeninfo");
  assert.equal(request.init.method, "POST");
  assert.equal(String(request.init.body), "access_token=access-token");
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
