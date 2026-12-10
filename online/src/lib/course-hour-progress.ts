export type CourseHourLesson = {
  id: string;
  studentCourseId: string | null;
  startsAt: Date | string;
  durationMinutes: number;
  status: string;
};

export type CourseHourProgress = {
  completedLessons: number;
  plannedLessons: number;
  courseProgressEnd: number | null;
  courseTotal: number | null;
};

const roundCourseUnits = (value: number) => Math.round(value * 10) / 10;
export const lessonCourseUnits = (durationMinutes: number) =>
  Math.round((durationMinutes / 60) * 10) / 10;

/** Mirrors Android getCourseCycles: round each session to tenths of an hour,
 * exclude cancelled/no-show sessions, and calculate positions chronologically.
 */
export function calculateCourseHourProgress(
  lessons: CourseHourLesson[],
  courseTotals: Map<string, number>,
): Map<string, CourseHourProgress> {
  const result = new Map<string, CourseHourProgress>();
  const byCourse = new Map<string, CourseHourLesson[]>();

  for (const lesson of lessons) {
    if (!lesson.studentCourseId) continue;
    const group = byCourse.get(lesson.studentCourseId) ?? [];
    group.push(lesson);
    byCourse.set(lesson.studentCourseId, group);
  }

  for (const [courseId, group] of byCourse) {
    const ordered = [...group].sort((a, b) =>
      new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime() ||
      a.id.localeCompare(b.id)
    );
    const total = courseTotals.get(courseId) ?? null;
    let planned = 0;
    let completed = 0;

    for (const lesson of ordered) {
      if (["cancelled", "no_show"].includes(lesson.status || "scheduled")) {
        result.set(lesson.id, { completedLessons: 0, plannedLessons: 0, courseProgressEnd: null, courseTotal: total });
        continue;
      }
      const units = lessonCourseUnits(lesson.durationMinutes);
      planned = roundCourseUnits(planned + units);
      if (lesson.status === "completed") completed = roundCourseUnits(completed + units);
      result.set(lesson.id, {
        completedLessons: completed,
        plannedLessons: planned,
        courseProgressEnd: planned,
        courseTotal: total,
      });
    }
  }
  return result;
}
