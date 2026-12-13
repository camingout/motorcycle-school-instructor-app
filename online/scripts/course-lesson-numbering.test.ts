import test from "node:test";
import assert from "node:assert/strict";
import { getChronologicalCourseLessonNumbers } from "../src/lib/course-lesson-numbering.ts";

test("numbers course sessions chronologically when a session is inserted between existing sessions", () => {
  const result = getChronologicalCourseLessonNumbers([
    { id: "later", startsAt: "2026-12-14T15:00:00.000Z" },
    { id: "first", startsAt: "2026-12-03T15:00:00.000Z" },
    { id: "inserted", startsAt: "2026-12-09T15:00:00.000Z" },
    { id: "middle", startsAt: "2026-12-07T15:00:00.000Z" },
  ]);
  assert.deepEqual(result, [
    { id: "first", lessonNumber: 1 },
    { id: "middle", lessonNumber: 2 },
    { id: "inserted", lessonNumber: 3 },
    { id: "later", lessonNumber: 4 },
  ]);
});

test("reorders numbers when an existing session is moved", () => {
  const result = getChronologicalCourseLessonNumbers([
    { id: "a", startsAt: "2026-12-10T10:00:00.000Z" },
    { id: "b", startsAt: "2026-12-07T10:00:00.000Z" },
  ]);
  assert.deepEqual(result, [
    { id: "b", lessonNumber: 1 },
    { id: "a", lessonNumber: 2 },
  ]);
});

test("uses the lesson id as a deterministic tie-breaker without mutating input", () => {
  const input = [
    { id: "b", startsAt: "2026-12-07T10:00:00.000Z" },
    { id: "a", startsAt: "2026-12-07T10:00:00.000Z" },
  ];
  const result = getChronologicalCourseLessonNumbers(input);
  assert.deepEqual(result, [
    { id: "a", lessonNumber: 1 },
    { id: "b", lessonNumber: 2 },
  ]);
  assert.equal(input[0].id, "b");
});
