import assert from "node:assert/strict";
import test from "node:test";
import { canEditStudent } from "../src/lib/student-permissions.ts";

const author = {
  role: "instructor" as const,
  userId: "user-a",
  instructorId: "instructor-a",
};
const instructorCreated = {
  createdByRole: "instructor" as const,
  createdByUserId: "user-a",
  createdByInstructorId: "instructor-a",
};

test("instructor author can edit their own card", () => {
  assert.equal(canEditStudent(author, instructorCreated), true);
});

test("another instructor cannot edit a colleague's card", () => {
  assert.equal(canEditStudent({
    role: "instructor",
    userId: "user-b",
    instructorId: "instructor-b",
  }, instructorCreated), false);
});

test("instructor cannot edit admin-created or legacy cards", () => {
  assert.equal(canEditStudent(author, {
    createdByRole: "admin",
    createdByUserId: "admin-user",
    createdByInstructorId: null,
  }), false);
  assert.equal(canEditStudent(author, {
    createdByRole: null,
    createdByUserId: null,
    createdByInstructorId: null,
  }), false);
});

test("owner and admin can edit any card in their organization", () => {
  for (const role of ["owner", "admin"] as const) {
    assert.equal(canEditStudent({
      role,
      userId: "admin-user",
      instructorId: null,
    }, {
      createdByRole: "instructor",
      createdByUserId: "user-a",
      createdByInstructorId: "instructor-a",
    }), true);
  }
});
