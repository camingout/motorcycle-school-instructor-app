import assert from "node:assert/strict";
import test from "node:test";
import { googleCalendarEventId } from "../src/lib/google-calendar/google-calendar-event-id.ts";

test("derives a stable Google-compatible event ID from a sync UUID", () => {
  const syncId = "123e4567-e89b-12d3-a456-426614174000";
  const first = googleCalendarEventId(syncId);
  assert.equal(first, "ip123e4567e89b12d3a456426614174000");
  assert.equal(googleCalendarEventId(syncId), first);
  assert.match(first, /^[a-v0-9]{5,1024}$/);
});

test("normalizes UUID casing but rejects malformed identifiers", () => {
  assert.equal(
    googleCalendarEventId("123E4567-E89B-12D3-A456-426614174000"),
    googleCalendarEventId("123e4567-e89b-12d3-a456-426614174000"),
  );
  assert.throws(() => googleCalendarEventId("not-a-uuid"));
  assert.throws(() => googleCalendarEventId("123e4567e89b12d3a456426614174000"));
});
