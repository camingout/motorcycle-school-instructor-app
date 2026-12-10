import assert from "node:assert/strict";
import test from "node:test";
import { resolveGoogleCalendarInstructorScope } from "../src/lib/google-calendar/authorization.ts";

const validContext = {
  userId: "11111111-1111-4111-8111-111111111111",
  organizationId: "22222222-2222-4222-8222-222222222222",
  instructorId: "33333333-3333-4333-8333-333333333333",
  role: "instructor" as const,
};

test("permits an active self-linked instructor scope for each organization role", () => {
  for (const role of ["owner", "admin", "instructor"] as const) {
    assert.deepEqual(
      resolveGoogleCalendarInstructorScope({ ...validContext, role }),
      {
        userId: validContext.userId,
        organizationId: validContext.organizationId,
        instructorId: validContext.instructorId,
      },
    );
  }
});

test("denies contexts without a linked active instructor profile", () => {
  assert.equal(
    resolveGoogleCalendarInstructorScope({ ...validContext, instructorId: null }),
    null,
  );
});

test("denies missing context and invalid organization, user, or instructor identifiers", () => {
  assert.equal(resolveGoogleCalendarInstructorScope(null), null);
  assert.equal(
    resolveGoogleCalendarInstructorScope({ ...validContext, userId: "not-a-uuid" }),
    null,
  );
  assert.equal(
    resolveGoogleCalendarInstructorScope({ ...validContext, organizationId: "not-a-uuid" }),
    null,
  );
  assert.equal(
    resolveGoogleCalendarInstructorScope({ ...validContext, instructorId: "not-a-uuid" }),
    null,
  );
});

test("denies unknown roles rather than granting delegated access", () => {
  assert.equal(
    resolveGoogleCalendarInstructorScope({
      ...validContext,
      role: "superadmin" as never,
    }),
    null,
  );
});
