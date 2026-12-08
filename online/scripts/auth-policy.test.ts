import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedGoogleSignIn } from "../src/lib/auth-policy.ts";

test("allows any Google account with a verified email", () => {
  assert.equal(isAllowedGoogleSignIn({ provider: "google", email: "new@example.com", emailVerified: true }), true);
});

test("normalizes email whitespace and casing while requiring a non-empty email", () => {
  assert.equal(isAllowedGoogleSignIn({ provider: "google", email: "  NEW@example.com ", emailVerified: true }), true);
  assert.equal(isAllowedGoogleSignIn({ provider: "google", email: "  ", emailVerified: true }), false);
});

test("rejects unverified email and non-Google providers", () => {
  assert.equal(isAllowedGoogleSignIn({ provider: "google", email: "new@example.com", emailVerified: false }), false);
  assert.equal(isAllowedGoogleSignIn({ provider: "github", email: "new@example.com", emailVerified: true }), false);
});
