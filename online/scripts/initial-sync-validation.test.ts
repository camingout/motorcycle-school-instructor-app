import test from "node:test";
import assert from "node:assert/strict";
import { assignCourseLessonNumbers } from "../src/lib/mobile-initial-sync.ts";

test("preserves explicit course numbers and fills missing numbers without collisions", () => {
  const result = assignCourseLessonNumbers([
    { id: "later", date: "2026-12-03", time: "10:00", courseLessonNumber: 2 },
    { id: "first", date: "2026-12-01", time: "10:00" },
    { id: "last", date: "2026-12-05", time: "10:00" },
  ], 10);
  assert.deepEqual(Object.fromEntries(result), { first: 1, later: 2, last: 3 });
});

test("fills gaps around explicit numbers", () => {
  const result = assignCourseLessonNumbers([
    { id: "a", date: "2026-12-01", time: "09:00", courseLessonNumber: 3 },
    { id: "b", date: "2026-12-02", time: "09:00" },
    { id: "c", date: "2026-12-03", time: "09:00", courseLessonNumber: 1 },
  ], 10);
  assert.deepEqual(Object.fromEntries(result), { a: 3, b: 2, c: 1 });
});

test("rejects duplicate explicit numbers", () => {
  assert.throws(() => assignCourseLessonNumbers([
    { id: "a", date: "2026-12-01", time: "09:00", courseLessonNumber: 2 },
    { id: "b", date: "2026-12-02", time: "09:00", courseLessonNumber: 2 },
  ], 10), /повторювані/);
});

test("allows more sessions than course hours", () => {
  const result = assignCourseLessonNumbers([
    { id: "a", date: "2026-12-01", time: "09:00" },
    { id: "b", date: "2026-12-02", time: "09:00" },
    { id: "c", date: "2026-12-03", time: "09:00" },
  ], 2);
  assert.deepEqual(Object.fromEntries(result), { a: 1, b: 2, c: 3 });
});
