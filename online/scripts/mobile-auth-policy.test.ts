import assert from "node:assert/strict";
import test from "node:test";
import {
  isVerifiedGoogleProfile,
  hasSingleActiveMobileOrganization,
} from "../src/lib/mobile-auth-policy.ts";

test("Google userinfo must identify a verified account", () => {
  assert.equal(isVerifiedGoogleProfile({
    sub: "google-subject",
    email: "instructor@example.com",
    email_verified: true,
  }), true);
  assert.equal(isVerifiedGoogleProfile({
    sub: "google-subject",
    email: "instructor@example.com",
    email_verified: false,
  }), false);
  assert.equal(isVerifiedGoogleProfile({
    sub: "",
    email: "instructor@example.com",
    email_verified: true,
  }), false);
  assert.equal(isVerifiedGoogleProfile({
    sub: "google-subject",
    email: "",
    email_verified: true,
  }), false);
});

test("mobile access is allowed only when exactly one active organization exists", () => {
  assert.equal(hasSingleActiveMobileOrganization([]), false);
  assert.equal(hasSingleActiveMobileOrganization([{ organizationId: "org-1" }]), true);
  assert.equal(
    hasSingleActiveMobileOrganization([
      { organizationId: "org-1" },
      { organizationId: "org-2" },
    ]),
    false,
  );
});
