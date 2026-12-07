import test from "node:test";
import assert from "node:assert/strict";
import { hasOrganizationRole, isActiveMembership } from "../src/lib/tenant-policy.ts";

test("only active memberships grant access", () => {
  assert.equal(isActiveMembership("active"), true);
  assert.equal(isActiveMembership("invited"), false);
  assert.equal(isActiveMembership("suspended"), false);
  assert.equal(isActiveMembership("left"), false);
  assert.equal(isActiveMembership(null), false);
});

test("known organization roles are accepted by default", () => {
  assert.equal(hasOrganizationRole("owner"), true);
  assert.equal(hasOrganizationRole("admin"), true);
  assert.equal(hasOrganizationRole("instructor"), true);
});

test("unknown and missing roles are denied", () => {
  assert.equal(hasOrganizationRole("superuser"), false);
  assert.equal(hasOrganizationRole(undefined), false);
  assert.equal(hasOrganizationRole(null), false);
});

test("role restrictions are enforced", () => {
  assert.equal(hasOrganizationRole("owner", ["owner", "admin"]), true);
  assert.equal(hasOrganizationRole("admin", ["owner", "admin"]), true);
  assert.equal(hasOrganizationRole("instructor", ["owner", "admin"]), false);
});
