import { assignDemoLessonNumbers, getDemoCourseProgress, isDemoTimeAvailable } from "./demo-data-adapter.ts";
import { demoCourses, demoInstructors, demoLessons, demoStudents, type DemoLesson, type DemoLessonSeed, type DemoLessonStatus, type DemoStudent } from "./demo-data.ts";

export type DemoCalendarState = {
  lessons: DemoLesson[];
  students: DemoStudent[];
  nextId: number;
  nextStudentId: number;
};

export type NewDemoLesson = Omit<DemoLesson, "id" | "courseLessonNumber" | "instructorId" | "trainingUnits" | "hourlyRate"> & { instructorId: string; trainingUnits: number; hourlyRate: number };
export type DemoLessonChanges = Partial<Pick<DemoLesson, "studentId" | "courseId" | "date" | "startTime" | "durationMinutes" | "lessonTypeName" | "notes">>;

export type DemoCalendarAction =
  | { type: "CREATE_LESSON"; lesson: NewDemoLesson }
  | { type: "UPDATE_LESSON"; lessonId: string; changes: DemoLessonChanges }
  | { type: "MOVE_LESSON"; lessonId: string; date: string; startTime: string }
  | { type: "SET_LESSON_STATUS"; lessonId: string; status: DemoLessonStatus }
  | { type: "CREATE_STUDENT"; student: Omit<DemoStudent, "id"> };

function localDate(year: number, monthIndex: number, day: number) {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const date = new Date(year, monthIndex, Math.min(day, lastDay));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

const isValidTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const occupiesNumber = (status: DemoLessonStatus) => status === "scheduled" || status === "completed" || status === "no_show";

function hasValidRelation(studentId: string, courseId: string | null, students: readonly DemoStudent[]) {
  const student = students.some(item => item.id === studentId);
  if (!student) return false;
  return courseId === null || demoCourses.some(course => course.id === courseId && course.studentId === studentId);
}

function hasCapacity(courseId: string, lessons: readonly DemoLesson[]) {
  const course = demoCourses.find(item => item.id === courseId);
  return !!course && getDemoCourseProgress(course, lessons).occupiedLessons < course.totalLessons;
}

function withUpdatedNumbers(state: DemoCalendarState, lessons: DemoLesson[]): DemoCalendarState {
  return { ...state, lessons: assignDemoLessonNumbers(demoCourses, lessons) };
}

function normalizeSeed(seed: DemoLessonSeed, referenceDate: Date): DemoLesson {
  return {
    id: seed.id,
    instructorId: seed.instructorId ?? null,
    studentId: seed.studentId,
    courseId: seed.courseId,
    date: localDate(referenceDate.getFullYear(), referenceDate.getMonth(), seed.day),
    startTime: seed.startTime,
    durationMinutes: seed.durationMinutes,
    trainingUnits: seed.trainingUnits ?? null,
    hourlyRate: seed.hourlyRate ?? null,
    lessonTypeName: seed.lessonTypeName,
    status: seed.status,
    notes: seed.notes,
    courseLessonNumber: null,
  };
}

/** Creates concrete local dates once; changing calendar months never rebases these records. */
export function createInitialDemoCalendarState(referenceDate = new Date()): DemoCalendarState {
  const lessons = assignDemoLessonNumbers(demoCourses, demoLessons.map(seed => normalizeSeed(seed, referenceDate)));
  return { lessons, students: [...demoStudents], nextId: demoLessons.length + 1, nextStudentId: 1 };
}

export function demoCalendarReducer(state: DemoCalendarState, action: DemoCalendarAction): DemoCalendarState {
  switch (action.type) {
    case "CREATE_STUDENT": {
      const fullName = action.student.fullName.trim();
      const phone = action.student.phone.trim();
      if (!fullName || !phone) return state;
      const student = { id: `demo-student-added-${String(state.nextStudentId).padStart(2, "0")}`, fullName, phone };
      return { ...state, students: [...state.students, student], nextStudentId: state.nextStudentId + 1 };
    }
    case "CREATE_LESSON": {
      const lesson = action.lesson;
      if (!hasValidRelation(lesson.studentId, lesson.courseId, state.students) || !demoInstructors.some(instructor => instructor.id === lesson.instructorId) || !isValidDate(lesson.date) || !isValidTime(lesson.startTime) || !Number.isInteger(lesson.durationMinutes) || lesson.durationMinutes <= 0 || !Number.isFinite(lesson.trainingUnits) || lesson.trainingUnits <= 0 || !Number.isFinite(lesson.hourlyRate) || lesson.hourlyRate < 0 || !lesson.lessonTypeName.trim()) return state;
      if (lesson.courseId && occupiesNumber(lesson.status) && !hasCapacity(lesson.courseId, state.lessons)) return state;
      if (!isDemoTimeAvailable(lesson.date, lesson.instructorId, lesson.startTime, lesson.durationMinutes, state.lessons)) return state;
      const created: DemoLesson = { ...lesson, id: `demo-lesson-${String(state.nextId).padStart(2, "0")}`, courseLessonNumber: null };
      return { ...withUpdatedNumbers(state, [...state.lessons, created]), nextId: state.nextId + 1 };
    }
    case "UPDATE_LESSON": {
      const current = state.lessons.find(lesson => lesson.id === action.lessonId);
      if (!current) return state;
      const updated = { ...current, ...action.changes };
      if (!hasValidRelation(updated.studentId, updated.courseId, state.students)) return state;
      const relationshipChanged = updated.courseId !== current.courseId || updated.studentId !== current.studentId;
      if (relationshipChanged && current.status !== "scheduled") return state;
      const dateTimeChanged = updated.date !== current.date || updated.startTime !== current.startTime;
      if (dateTimeChanged && current.status !== "scheduled" && current.status !== "completed") return state;
      if (!isValidDate(updated.date) || !isValidTime(updated.startTime)) return state;
      if (relationshipChanged && updated.courseId && !hasCapacity(updated.courseId, state.lessons)) return state;
      if (!Number.isInteger(updated.durationMinutes) || updated.durationMinutes <= 0 || !updated.lessonTypeName.trim()) return state;
      if ((dateTimeChanged || updated.durationMinutes !== current.durationMinutes) && updated.instructorId && !isDemoTimeAvailable(updated.date, updated.instructorId, updated.startTime, updated.durationMinutes, state.lessons, current.id)) return state;
      const lessons = state.lessons.map(lesson => lesson.id === current.id ? { ...updated, courseLessonNumber: relationshipChanged ? null : current.courseLessonNumber } : lesson);
      return withUpdatedNumbers(state, lessons);
    }
    case "MOVE_LESSON": {
      const current = state.lessons.find(lesson => lesson.id === action.lessonId);
      if (!current || current.status !== "scheduled" || !isValidDate(action.date) || !isValidTime(action.startTime)) return state;
      if (current.instructorId && !isDemoTimeAvailable(action.date, current.instructorId, action.startTime, current.durationMinutes, state.lessons, current.id)) return state;
      return withUpdatedNumbers(state, state.lessons.map(lesson => lesson.id === current.id ? { ...lesson, date: action.date, startTime: action.startTime } : lesson));
    }
    case "SET_LESSON_STATUS": {
      const current = state.lessons.find(lesson => lesson.id === action.lessonId);
      if (!current || current.status !== "scheduled") return state;
      if (current.status === action.status) return state;
      const lessons = state.lessons.map(lesson => lesson.id === current.id ? {
        ...lesson,
        status: action.status,
        courseLessonNumber: action.status === "cancelled" ? null : lesson.courseLessonNumber,
      } : lesson);
      return withUpdatedNumbers(state, lessons);
    }
  }
}
