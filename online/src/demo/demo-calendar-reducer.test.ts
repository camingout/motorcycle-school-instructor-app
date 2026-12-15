import assert from "node:assert/strict";
import test from "node:test";
import { assignDemoLessonNumbers, getDemoCalendarData, getDemoCourseProgress, getDemoDaySlots, isDemoTimeAvailable } from "./demo-data-adapter.ts";
import { demoCourses } from "./demo-data.ts";
import { createInitialDemoCalendarState, demoCalendarReducer } from "./demo-calendar-reducer.ts";

const course = (id: string) => {
  const result = demoCourses.find(item => item.id === id);
  assert.ok(result);
  return result;
};

const lesson = (state: ReturnType<typeof createInitialDemoCalendarState>, id: string) => {
  const result = state.lessons.find(item => item.id === id);
  assert.ok(result);
  return result;
};

test("initial state preserves the agreed historical progress and assigns lesson numbers", () => {
  const state = createInitialDemoCalendarState(new Date(2026, 3, 1));
  assert.deepEqual(demoCourses.map(item => getDemoCourseProgress(item, state.lessons).completedLessons), [4, 6, 2]);
  assert.deepEqual(demoCourses.map(item => getDemoCourseProgress(item, state.lessons).occupiedLessons), [6, 8, 5]);
  assert.equal(lesson(state, "demo-lesson-01").courseLessonNumber, 4);
  assert.equal(lesson(state, "demo-lesson-05").courseLessonNumber, 5);
  assert.equal(lesson(state, "demo-lesson-09").courseLessonNumber, 6);
  assert.equal(lesson(state, "demo-lesson-11").courseLessonNumber, 5);
});

test("completed, scheduled and no-show occupy numbers; only completed increments progress", () => {
  const state = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const irynaCourse = course("demo-course-iryna");
  const progress = getDemoCourseProgress(irynaCourse, state.lessons);
  assert.deepEqual(progress, { completedLessons: 2, occupiedLessons: 5, remainingLessons: 1 });
  assert.equal(lesson(state, "demo-lesson-03").courseLessonNumber, 3);
  assert.equal(lesson(state, "demo-lesson-07").courseLessonNumber, 4);
  assert.equal(lesson(state, "demo-lesson-11").courseLessonNumber, 5);
  assert.equal(lesson(state, "demo-lesson-08").courseLessonNumber, null);
});

test("creating a lesson assigns the next chronological number without increasing completed progress", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const state = demoCalendarReducer(initial, {
    type: "CREATE_LESSON",
    lesson: {
      instructorId: "demo-instructor-1", studentId: "demo-student-anna", courseId: "demo-course-anna", date: "2026-04-22", startTime: "10:00",
      durationMinutes: 60, trainingUnits: 1, hourlyRate: 500, lessonTypeName: "Практичне заняття", status: "scheduled", notes: null,
    },
  });
  const created = state.lessons.find(item => item.id === "demo-lesson-12");
  assert.ok(created);
  assert.equal(created.courseLessonNumber, 7);
  assert.equal(created.instructorId, "demo-instructor-1");
  assert.equal(created.trainingUnits, 1);
  assert.equal(created.hourlyRate, 500);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), state.lessons).completedLessons, 4);
});

test("full courses reject another occupied lesson, but cancelled lessons do not occupy a number", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const rejected = demoCalendarReducer(initial, {
    type: "CREATE_LESSON",
    lesson: {
      instructorId: "demo-instructor-1", studentId: "demo-student-maksym", courseId: "demo-course-maksym", date: "2026-04-25", startTime: "09:00",
      durationMinutes: 60, trainingUnits: 1, hourlyRate: 500, lessonTypeName: "Практичне заняття", status: "scheduled", notes: null,
    },
  });
  assert.equal(rejected, initial);

  const cancelled = demoCalendarReducer(initial, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-05", status: "cancelled" });
  assert.equal(lesson(cancelled, "demo-lesson-05").courseLessonNumber, null);
  assert.equal(lesson(cancelled, "demo-lesson-09").courseLessonNumber, 5);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), cancelled.lessons).completedLessons, 4);
});

test("new students are local reducer data and can receive a one-off lesson", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const withStudent = demoCalendarReducer(initial, { type: "CREATE_STUDENT", student: { fullName: "Тестовий Учень", phone: "+380 00 000 00 05" } });
  assert.equal(withStudent.students.at(-1)?.id, "demo-student-added-01");
  assert.equal(demoCalendarReducer(initial, { type: "CREATE_STUDENT", student: { fullName: " ", phone: "" } }), initial);
  const withLesson = demoCalendarReducer(withStudent, {
    type: "CREATE_LESSON",
    lesson: { instructorId: "demo-instructor-1", studentId: "demo-student-added-01", courseId: null, date: "2026-04-22", startTime: "10:00", durationMinutes: 60, trainingUnits: 1, hourlyRate: 0, lessonTypeName: "Пробне заняття", status: "scheduled", notes: null },
  });
  assert.equal(getDemoCalendarData(new Date(2026, 3, 1), withLesson.lessons, withLesson.students).lessons.find(item => item.studentId === "demo-student-added-01")?.studentName, "Тестовий Учень");
});

test("day availability respects instructor, intervals, breaks, duration and workday bounds", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const baseLesson = { instructorId: "demo-instructor-1", studentId: "demo-student-danylo", courseId: null, date: "2026-04-22", durationMinutes: 60, trainingUnits: 1, hourlyRate: 500, lessonTypeName: "Практичне заняття", status: "scheduled" as const, notes: null };
  const first = demoCalendarReducer(initial, { type: "CREATE_LESSON", lesson: { ...baseLesson, startTime: "09:00" } });
  assert.notEqual(first, initial);
  assert.equal(demoCalendarReducer(first, { type: "CREATE_LESSON", lesson: { ...baseLesson, startTime: "09:30" } }), first);
  assert.notEqual(demoCalendarReducer(first, { type: "CREATE_LESSON", lesson: { ...baseLesson, instructorId: "demo-instructor-2", startTime: "09:30" } }), first);
  assert.equal(demoCalendarReducer(first, { type: "CREATE_LESSON", lesson: { ...baseLesson, startTime: "12:30" } }), first);
  assert.equal(demoCalendarReducer(first, { type: "CREATE_LESSON", lesson: { ...baseLesson, startTime: "18:30" } }), first);
  assert.equal(isDemoTimeAvailable("2026-04-22", "demo-instructor-1", "11:30", 120, first.lessons), false);
  const slots = getDemoDaySlots("2026-04-22", "demo-instructor-1", 60, first.lessons);
  assert.equal(slots[0].status, "busy");
  assert.equal(slots[0].selectable, false);
  assert.equal(slots[4].status, "break");
  const cancelled = demoCalendarReducer(first, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-12", status: "cancelled" });
  assert.equal(getDemoDaySlots("2026-04-22", "demo-instructor-1", 60, cancelled.lessons)[0].status, "free");
});

test("move and edit reducers reject instructor-time overlaps without changing state", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const base = { instructorId: "demo-instructor-1", studentId: "demo-student-danylo", courseId: null, date: "2026-04-22", durationMinutes: 60, trainingUnits: 1, hourlyRate: 500, lessonTypeName: "Практичне заняття", status: "scheduled" as const, notes: null };
  const first = demoCalendarReducer(initial, { type: "CREATE_LESSON", lesson: { ...base, startTime: "09:00" } });
  const second = demoCalendarReducer(first, { type: "CREATE_LESSON", lesson: { ...base, startTime: "10:00" } });
  assert.notEqual(second, first);
  assert.equal(demoCalendarReducer(second, { type: "MOVE_LESSON", lessonId: "demo-lesson-12", date: "2026-04-22", startTime: "09:30" }), second);
  assert.equal(demoCalendarReducer(second, { type: "UPDATE_LESSON", lessonId: "demo-lesson-12", changes: { durationMinutes: 90 } }), second);
});

test("moving a scheduled lesson changes its number while completed numbers remain fixed", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const moved = demoCalendarReducer(initial, { type: "MOVE_LESSON", lessonId: "demo-lesson-09", date: "2026-04-05", startTime: "08:00" });
  assert.equal(lesson(moved, "demo-lesson-01").courseLessonNumber, 4);
  assert.equal(lesson(moved, "demo-lesson-09").courseLessonNumber, 5);
  assert.equal(lesson(moved, "demo-lesson-05").courseLessonNumber, 6);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), moved.lessons).completedLessons, getDemoCourseProgress(course("demo-course-anna"), initial.lessons).completedLessons);
  assert.equal(moved.lessons.length, initial.lessons.length);
  assert.equal(moved.lessons.filter(item => item.id === "demo-lesson-09").length, 1);
});

test("moving a scheduled lesson to another month updates only its date and time", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const before = lesson(initial, "demo-lesson-05");
  const moved = demoCalendarReducer(initial, { type: "MOVE_LESSON", lessonId: before.id, date: "2026-05-05", startTime: "13:15" });
  const after = lesson(moved, before.id);

  assert.equal(after.date, "2026-05-05");
  assert.equal(after.startTime, "13:15");
  for (const key of ["studentId", "courseId", "durationMinutes", "lessonTypeName", "notes", "status"] as const) assert.equal(after[key], before[key]);
  assert.equal(after.courseLessonNumber, 6);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), moved.lessons).completedLessons, getDemoCourseProgress(course("demo-course-anna"), initial.lessons).completedLessons);
  assert.equal(moved.lessons.length, initial.lessons.length);
  assert.equal(getDemoCalendarData(new Date(2026, 3, 1), moved.lessons).lessons.some(item => item.id === before.id), false);
  assert.equal(getDemoCalendarData(new Date(2026, 4, 1), moved.lessons).lessons.filter(item => item.id === before.id).length, 1);
});

test("completed, cancelled and no-show lessons cannot be moved", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  for (const lessonId of ["demo-lesson-01", "demo-lesson-08", "demo-lesson-11"]) {
    const rejected = demoCalendarReducer(initial, { type: "MOVE_LESSON", lessonId, date: "2026-05-05", startTime: "13:15" });
    assert.equal(rejected, initial);
  }
});

test("completing a scheduled lesson preserves its number and increments progress", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const completed = demoCalendarReducer(initial, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-05", status: "completed" });
  assert.equal(lesson(completed, "demo-lesson-05").courseLessonNumber, 5);
  assert.equal(lesson(completed, "demo-lesson-09").courseLessonNumber, 6);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), completed.lessons).completedLessons, 5);
});

test("no-show keeps an occupied number without progress and cannot later be cancelled", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const noShow = demoCalendarReducer(initial, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-05", status: "no_show" });
  assert.equal(lesson(noShow, "demo-lesson-05").courseLessonNumber, 5);
  assert.equal(lesson(noShow, "demo-lesson-09").courseLessonNumber, 6);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), noShow.lessons).completedLessons, 4);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), noShow.lessons).occupiedLessons, 6);

  const cancelled = demoCalendarReducer(noShow, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-05", status: "cancelled" });
  assert.equal(cancelled, noShow);
  assert.equal(lesson(cancelled, "demo-lesson-05").courseLessonNumber, 5);
  assert.equal(lesson(cancelled, "demo-lesson-09").courseLessonNumber, 6);
});

test("updates allow lesson details but reject mismatched student-course pairs", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const updated = demoCalendarReducer(initial, { type: "UPDATE_LESSON", lessonId: "demo-lesson-05", changes: { notes: "Зустріч біля майданчика" } });
  assert.equal(lesson(updated, "demo-lesson-05").notes, "Зустріч біля майданчика");
  assert.equal(lesson(updated, "demo-lesson-05").courseLessonNumber, 5);

  const rejected = demoCalendarReducer(updated, { type: "UPDATE_LESSON", lessonId: "demo-lesson-05", changes: { studentId: "demo-student-maksym" } });
  assert.equal(rejected, updated);
});

test("completed lesson edits preserve its course, number and progress while allowing date and time updates", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const updated = demoCalendarReducer(initial, {
    type: "UPDATE_LESSON",
    lessonId: "demo-lesson-01",
    changes: { date: "2026-05-12", startTime: "13:30", durationMinutes: 120, lessonTypeName: "Міський рух", notes: "Уточнений маршрут" },
  });
  const completed = lesson(updated, "demo-lesson-01");
  assert.equal(completed.date, "2026-05-12");
  assert.equal(completed.startTime, "13:30");
  assert.equal(completed.courseId, "demo-course-anna");
  assert.equal(completed.courseLessonNumber, 4);
  assert.equal(getDemoCourseProgress(course("demo-course-anna"), updated.lessons).completedLessons, 4);

  const changedRelationship = demoCalendarReducer(updated, {
    type: "UPDATE_LESSON", lessonId: "demo-lesson-01", changes: { studentId: "demo-student-iryna", courseId: "demo-course-iryna" },
  });
  assert.equal(changedRelationship, updated);
});

test("scheduled edits can change date, student and matching course, subject to course capacity", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const moved = demoCalendarReducer(initial, { type: "UPDATE_LESSON", lessonId: "demo-lesson-09", changes: { date: "2026-04-05", startTime: "08:00" } });
  assert.equal(lesson(moved, "demo-lesson-09").courseLessonNumber, 5);
  assert.equal(lesson(moved, "demo-lesson-05").courseLessonNumber, 6);
  assert.equal(lesson(moved, "demo-lesson-01").courseLessonNumber, 4);

  const reassigned = demoCalendarReducer(initial, {
    type: "UPDATE_LESSON", lessonId: "demo-lesson-05", changes: { studentId: "demo-student-iryna", courseId: "demo-course-iryna" },
  });
  assert.equal(lesson(reassigned, "demo-lesson-05").studentId, "demo-student-iryna");
  assert.equal(lesson(reassigned, "demo-lesson-05").courseId, "demo-course-iryna");
  assert.equal(getDemoCourseProgress(course("demo-course-iryna"), reassigned.lessons).occupiedLessons, 6);

  const fullCourse = demoCalendarReducer(initial, {
    type: "UPDATE_LESSON", lessonId: "demo-lesson-05", changes: { studentId: "demo-student-maksym", courseId: "demo-course-maksym" },
  });
  assert.equal(fullCourse, initial);
  const mismatched = demoCalendarReducer(initial, {
    type: "UPDATE_LESSON", lessonId: "demo-lesson-05", changes: { studentId: "demo-student-iryna" },
  });
  assert.equal(mismatched, initial);
});

test("date and time edits remain unavailable for cancelled and no-show lessons", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  const cancelledEdit = demoCalendarReducer(initial, { type: "UPDATE_LESSON", lessonId: "demo-lesson-08", changes: { date: "2026-05-01" } });
  const noShowEdit = demoCalendarReducer(initial, { type: "UPDATE_LESSON", lessonId: "demo-lesson-11", changes: { startTime: "12:00" } });
  assert.equal(cancelledEdit, initial);
  assert.equal(noShowEdit, initial);
});

test("status transitions are allowed only once from scheduled", () => {
  const initial = createInitialDemoCalendarState(new Date(2026, 3, 1));
  for (const status of ["completed", "cancelled", "no_show"] as const) {
    const changed = demoCalendarReducer(initial, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-05", status });
    assert.notEqual(changed, initial);
    const repeated = demoCalendarReducer(changed, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-05", status: "scheduled" });
    assert.equal(repeated, changed);
    const alternate = demoCalendarReducer(changed, { type: "SET_LESSON_STATUS", lessonId: "demo-lesson-05", status: status === "cancelled" ? "completed" : "cancelled" });
    assert.equal(alternate, changed);
  }
});

test("number assignment does not mutate input and breaks same-time ties by lesson ID", () => {
  const source = [
    { ...lesson(createInitialDemoCalendarState(new Date(2026, 3, 1)), "demo-lesson-05"), id: "b", date: "2026-04-10", startTime: "10:00", courseLessonNumber: null },
    { ...lesson(createInitialDemoCalendarState(new Date(2026, 3, 1)), "demo-lesson-09"), id: "a", date: "2026-04-10", startTime: "10:00", courseLessonNumber: null },
  ];
  const result = assignDemoLessonNumbers(demoCourses, source);
  assert.equal(result.find(item => item.id === "a")?.courseLessonNumber, 4);
  assert.equal(result.find(item => item.id === "b")?.courseLessonNumber, 5);
  assert.equal(source[0].courseLessonNumber, null);
});
