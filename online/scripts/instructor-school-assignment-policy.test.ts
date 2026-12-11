import test from "node:test";
import assert from "node:assert/strict";
import { resolveInstructorSchoolAccess } from "../src/lib/instructor-school-access.ts";

test("explicit assignments allow only assigned schools", () => {
  assert.equal(resolveInstructorSchoolAccess({
    assignedSchoolIds: ["main", "branch-a"], selectedSchoolId: "branch-a", mainSchoolId: "main",
  }), "assigned");
  assert.equal(resolveInstructorSchoolAccess({
    assignedSchoolIds: ["main", "branch-a"], selectedSchoolId: "branch-b", mainSchoolId: "main",
  }), "denied");
});

test("legacy instructor without assignments may bootstrap only to main school", () => {
  assert.equal(resolveInstructorSchoolAccess({
    assignedSchoolIds: [], selectedSchoolId: "main", mainSchoolId: "main",
  }), "legacy-main-bootstrap");
  assert.equal(resolveInstructorSchoolAccess({
    assignedSchoolIds: [], selectedSchoolId: "branch-a", mainSchoolId: "main",
  }), "denied");
});

test("missing main school denies legacy bootstrap", () => {
  assert.equal(resolveInstructorSchoolAccess({
    assignedSchoolIds: [], selectedSchoolId: "main", mainSchoolId: null,
  }), "denied");
});
