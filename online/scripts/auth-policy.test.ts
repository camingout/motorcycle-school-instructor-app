import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedAdminGoogleSignIn } from "../src/lib/auth-policy.ts";

const allowed = "instructor@example.com";

test("allows the configured Google account with verified email", () => {
  assert.equal(isAllowedAdminGoogleSignIn({
    provider: "google",
    email: allowed,
    emailVerified: true,
    adminEmail: allowed,
  }), true);
});

test("normalizes whitespace and email casing", () => {
  assert.equal(isAllowedAdminGoogleSignIn({
    provider: "google",
    email: "  INSTRUCTOR@example.com ",
    emailVerified: true,
    adminEmail: " instructor@example.com ",
  }), true);
});

test("rejects a different account", () => {
  assert.equal(isAllowedAdminGoogleSignIn({
    provider: "google",
    email: "other@example.com",
    emailVerified: true,
    adminEmail: allowed,
  }), false);
});

test("rejects unverified email", () => {
  assert.equal(isAllowedAdminGoogleSignIn({
    provider: "google",
    email: allowed,
    emailVerified: false,
    adminEmail: allowed,
  }), false);
});

test("rejects other providers and missing allowlist", () => {
  assert.equal(isAllowedAdminGoogleSignIn({
    provider: "github",
    email: allowed,
    emailVerified: true,
    adminEmail: allowed,
  }), false);
  assert.equal(isAllowedAdminGoogleSignIn({
    provider: "google",
    email: allowed,
    emailVerified: true,
  }), false);
});
