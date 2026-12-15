import { demoBreaks, demoCourses, demoInstructors, demoLessons, demoStudents, type DemoCourse, type DemoLesson, type DemoLessonSeed, type DemoStudent } from "./demo-data.ts";

export type DemoCourseProgress = {
  completedLessons: number;
  occupiedLessons: number;
  remainingLessons: number;
};

export type DemoCalendarLesson = DemoLesson & {
  studentName: string;
  studentPhone: string;
  instructorName: string | null;
  courseName: string | null;
  startsAt: string;
  endsAt: string;
  courseProgress: DemoCourseProgress | null;
};

export type DemoCalendarData = {
  lessons: DemoCalendarLesson[];
  courses: DemoCourse[];
};

const toMinutes = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

export const DEMO_WORKDAY_START = 9 * 60;
export const DEMO_WORKDAY_END = 19 * 60;

export function isDemoTimeAvailable(date: string, instructorId: string, startTime: string, durationMinutes: number, lessons: readonly DemoLesson[], excludeLessonId?: string) {
  const start = toMinutes(startTime);
  const end = start + durationMinutes;
  if (!Number.isInteger(start) || !Number.isInteger(durationMinutes) || durationMinutes <= 0 || start < DEMO_WORKDAY_START || end > DEMO_WORKDAY_END) return false;
  if (demoBreaks.some(item => start < toMinutes(item.endTime) && end > toMinutes(item.startTime))) return false;
  return !lessons.some(lesson => {
    if (lesson.id === excludeLessonId || lesson.instructorId !== instructorId || lesson.date !== date || lesson.status === "cancelled") return false;
    const lessonStart = toMinutes(lesson.startTime);
    const lessonEnd = lessonStart + lesson.durationMinutes;
    return start < lessonEnd && end > lessonStart;
  });
}

export type DemoDaySlot = { startTime: string; endTime: string; status: "free" | "busy" | "break"; selectable: boolean };

export function getDemoDaySlots(date: string, instructorId: string, durationMinutes: number, lessons: readonly DemoLesson[]): DemoDaySlot[] {
  return Array.from({ length: 10 }, (_, index) => {
    const startMinute = DEMO_WORKDAY_START + index * 60;
    const endMinute = startMinute + 60;
    const startTime = `${String(Math.floor(startMinute / 60)).padStart(2, "0")}:00`;
    const endTime = `${String(Math.floor(endMinute / 60)).padStart(2, "0")}:00`;
    const onBreak = demoBreaks.some(item => startMinute < toMinutes(item.endTime) && endMinute > toMinutes(item.startTime));
    const occupied = lessons.some(lesson => lesson.instructorId === instructorId && lesson.date === date && lesson.status !== "cancelled" && startMinute < toMinutes(lesson.startTime) + lesson.durationMinutes && endMinute > toMinutes(lesson.startTime));
    return { startTime, endTime, status: onBreak ? "break" : occupied ? "busy" : "free", selectable: isDemoTimeAvailable(date, instructorId, startTime, durationMinutes, lessons) };
  });
}

function dateString(year: number, monthIndex: number, day: number) {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const date = new Date(year, monthIndex, Math.min(day, lastDay));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function compareLessons(a: DemoLesson, b: DemoLesson) {
  return `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`) || a.id.localeCompare(b.id);
}

const occupiesCourseNumber = (lesson: DemoLesson) => lesson.status === "completed" || lesson.status === "scheduled" || lesson.status === "no_show";

export function getDemoCourseProgress(course: DemoCourse, lessons: readonly DemoLesson[]): DemoCourseProgress {
  const courseLessons = lessons.filter(lesson => lesson.courseId === course.id);
  const completedLessons = course.historicalCompletedLessons + courseLessons.filter(lesson => lesson.status === "completed").length;
  const occupiedLessons = course.historicalCompletedLessons + courseLessons.filter(occupiesCourseNumber).length;
  return {
    completedLessons,
    occupiedLessons,
    remainingLessons: Math.max(0, course.totalLessons - occupiedLessons),
  };
}

/** Assigns stable numbers to completed lessons and chronological slots to scheduled/no-show lessons. */
export function assignDemoLessonNumbers(courses: readonly DemoCourse[], lessons: readonly DemoLesson[]): DemoLesson[] {
  const coursesById = new Map(courses.map(course => [course.id, course]));
  const lessonNumbers = new Map<string, number | null>();

  for (const lesson of lessons) {
    if (!lesson.courseId || lesson.status === "cancelled") lessonNumbers.set(lesson.id, null);
  }

  for (const course of courses) {
    const courseLessons = lessons.filter(lesson => lesson.courseId === course.id);
    const usedNumbers = new Set<number>(Array.from({ length: course.historicalCompletedLessons }, (_, index) => index + 1));
    const completedLessons = courseLessons.filter(lesson => lesson.status === "completed").sort(compareLessons);

    for (const lesson of completedLessons) {
      const number = lesson.courseLessonNumber;
      if (number && number > course.historicalCompletedLessons && !usedNumbers.has(number)) {
        usedNumbers.add(number);
        lessonNumbers.set(lesson.id, number);
      }
    }
    for (const lesson of completedLessons) {
      if (lessonNumbers.get(lesson.id) !== undefined) continue;
      let number = course.historicalCompletedLessons + 1;
      while (usedNumbers.has(number)) number += 1;
      usedNumbers.add(number);
      lessonNumbers.set(lesson.id, number);
    }

    const plannedLessons = courseLessons.filter(lesson => lesson.status === "scheduled" || lesson.status === "no_show").sort(compareLessons);
    for (const lesson of plannedLessons) {
      let number = course.historicalCompletedLessons + 1;
      while (usedNumbers.has(number)) number += 1;
      usedNumbers.add(number);
      lessonNumbers.set(lesson.id, number);
    }
  }

  return lessons.map(lesson => ({
    ...lesson,
    courseLessonNumber: lesson.courseId && coursesById.has(lesson.courseId) ? lessonNumbers.get(lesson.id) ?? null : null,
  }));
}

function monthRelativeLessons(month: Date, seeds: readonly DemoLessonSeed[]): DemoLesson[] {
  return seeds.map(({ day, ...lesson }) => ({
    ...lesson,
    date: dateString(month.getFullYear(), month.getMonth(), day),
    courseLessonNumber: null,
  }));
}

/** Builds local display data. Passing reducer state uses fixed dates; the default keeps existing month-relative fixtures. */
export function getDemoCalendarData(month: Date, sourceLessons?: readonly DemoLesson[], sourceStudents: readonly DemoStudent[] = demoStudents): DemoCalendarData {
  const lessons = assignDemoLessonNumbers(demoCourses, sourceLessons ?? monthRelativeLessons(month, demoLessons));
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  const studentsById = new Map(sourceStudents.map(student => [student.id, student]));
  const coursesById = new Map(demoCourses.map(course => [course.id, course]));
  const instructorsById = new Map(demoInstructors.map(instructor => [instructor.id, instructor]));
  const visibleLessons = lessons.filter(lesson => lesson.date.startsWith(`${monthKey}-`)).map(lesson => {
    const student = studentsById.get(lesson.studentId);
    if (!student) return null;
    const course = lesson.courseId ? coursesById.get(lesson.courseId) ?? null : null;
    const startsAtDate = new Date(`${lesson.date}T${lesson.startTime}:00`);
    const endsAtDate = new Date(startsAtDate.getTime() + lesson.durationMinutes * 60_000);
    return {
      ...lesson,
      studentName: student.fullName,
      studentPhone: student.phone,
      instructorName: lesson.instructorId ? instructorsById.get(lesson.instructorId)?.fullName ?? null : null,
      courseName: course?.name ?? null,
      startsAt: startsAtDate.toISOString(),
      endsAt: endsAtDate.toISOString(),
      courseProgress: course ? getDemoCourseProgress(course, lessons) : null,
    } satisfies DemoCalendarLesson;
  }).filter((lesson): lesson is DemoCalendarLesson => lesson !== null)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const courses = demoCourses.map(course => {
    const progress = getDemoCourseProgress(course, lessons);
    return { ...course, completedLessons: progress.completedLessons, plannedLessons: progress.remainingLessons };
  });
  return { lessons: visibleLessons, courses };
}
