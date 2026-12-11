import test from "node:test";
import assert from "node:assert/strict";
import { calculateCourseHourProgress, lessonCourseUnits } from "../src/lib/course-hour-progress.ts";

const totals = new Map([["course-1", 10]]);
const lesson = (id: string, startsAt: string, durationMinutes: number, status = "scheduled", studentCourseId: string | null = "course-1") => ({
  id, startsAt, durationMinutes, status, studentCourseId,
});

test("converts 60, 90 and 120 minutes to Android course hour units", () => {
  assert.equal(lessonCourseUnits(30), 0.5);
  assert.equal(lessonCourseUnits(60), 1);
  assert.equal(lessonCourseUnits(90), 1.5);
  assert.equal(lessonCourseUnits(120), 2);
  assert.equal(lessonCourseUnits(150), 2.5);
});

test("calculates cumulative course position in chronological order", () => {
  const progress = calculateCourseHourProgress([
    lesson("third", "2026-12-03T09:00:00.000Z", 120),
    lesson("first", "2026-12-01T09:00:00.000Z", 60),
    lesson("second", "2026-12-02T09:00:00.000Z", 90),
  ], totals);

  assert.equal(progress.get("first")?.courseProgressEnd, 1);
  assert.equal(progress.get("second")?.courseProgressEnd, 2.5);
  assert.equal(progress.get("third")?.courseProgressEnd, 4.5);
});

test("excludes cancelled and no-show sessions without consuming course hours", () => {
  const progress = calculateCourseHourProgress([
    lesson("done", "2026-12-01T09:00:00.000Z", 60, "completed"),
    lesson("cancelled", "2026-12-02T09:00:00.000Z", 120, "cancelled"),
    lesson("no-show", "2026-12-03T09:00:00.000Z", 90, "no_show"),
    lesson("next", "2026-12-04T09:00:00.000Z", 90),
  ], totals);

  assert.equal(progress.get("done")?.courseProgressEnd, 1);
  assert.equal(progress.get("cancelled")?.courseProgressEnd, null);
  assert.equal(progress.get("no-show")?.courseProgressEnd, null);
  assert.equal(progress.get("next")?.courseProgressEnd, 2.5);
});

test("moving a lesson recalculates positions without changing course identity", () => {
  const before = calculateCourseHourProgress([
    lesson("a", "2026-12-01T09:00:00.000Z", 60),
    lesson("b", "2026-12-02T09:00:00.000Z", 120),
  ], totals);
  const after = calculateCourseHourProgress([
    lesson("a", "2026-12-03T09:00:00.000Z", 60),
    lesson("b", "2026-12-02T09:00:00.000Z", 120),
  ], totals);

  assert.equal(before.get("b")?.courseProgressEnd, 3);
  assert.equal(after.get("b")?.courseProgressEnd, 2);
  assert.equal(after.get("a")?.courseProgressEnd, 3);
});

test("does not mix lessons from separate courses", () => {
  const progress = calculateCourseHourProgress([
    lesson("a", "2026-12-01T09:00:00.000Z", 120, "scheduled", "course-1"),
    lesson("b", "2026-12-01T10:00:00.000Z", 60, "scheduled", "course-2"),
  ], new Map([["course-1", 10], ["course-2", 15]]));

  assert.equal(progress.get("a")?.courseProgressEnd, 2);
  assert.equal(progress.get("a")?.courseTotal, 10);
  assert.equal(progress.get("b")?.courseProgressEnd, 1);
  assert.equal(progress.get("b")?.courseTotal, 15);
});
