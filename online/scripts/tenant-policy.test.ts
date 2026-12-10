import test from "node:test";
import assert from "node:assert/strict";
import {
  findAvailableOrganization,
  hasOrganizationRole,
  isActiveMembership,
  resolveActiveOrganizationId,
} from "../src/lib/tenant-policy.ts";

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


test("one available organization is selected automatically", () => {
  const available = [{ organizationId: "org-a" }];
  assert.equal(resolveActiveOrganizationId(available, null), "org-a");
});

test("multiple organizations require an explicit available selection", () => {
  const available = [
    { organizationId: "org-a" },
    { organizationId: "org-b" },
  ];
  assert.equal(resolveActiveOrganizationId(available), null);
  assert.equal(resolveActiveOrganizationId(available, "org-b"), "org-b");
});

test("a stale or foreign organization cookie is rejected", () => {
  const userAOrganizations = [
    { organizationId: "org-a" },
    { organizationId: "org-c" },
  ];
  assert.equal(resolveActiveOrganizationId(userAOrganizations, "org-b"), null);
  assert.equal(findAvailableOrganization(userAOrganizations, "org-b"), null);
});

test("an organization outside the authenticated user's membership list cannot be selected", () => {
  const userAOrganizations = [{ organizationId: "org-a" }];
  const userBOrganizations = [{ organizationId: "org-b" }];

  assert.equal(findAvailableOrganization(userAOrganizations, "org-a")?.organizationId, "org-a");
  assert.equal(findAvailableOrganization(userAOrganizations, "org-b"), null);
  assert.equal(resolveActiveOrganizationId(userBOrganizations, "org-a"), "org-b");
});
