export type CourseHourLesson = {
  id: string;
  studentCourseId: string | null;
  startsAt: Date | string;
  durationMinutes: number;
  status: string;
};

export type CourseHourProgress = {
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

  for (const [courseId, group] of Array.from(byCourse.entries())) {
    const timestamp = (value: Date | string) => value instanceof Date ? value.getTime() : Date.parse(value);
    const ordered = [...group].sort((a, b) =>
      timestamp(a.startsAt) - timestamp(b.startsAt) || a.id.localeCompare(b.id)
    );
    const total = courseTotals.get(courseId) ?? null;
    let planned = 0;

    for (const lesson of ordered) {
      if (["cancelled", "no_show"].includes(lesson.status || "scheduled")) {
        result.set(lesson.id, { courseProgressEnd: null, courseTotal: total });
        continue;
      }
      const units = lessonCourseUnits(lesson.durationMinutes);
      planned = roundCourseUnits(planned + units);
      result.set(lesson.id, { courseProgressEnd: planned, courseTotal: total });
    }
  }
  return result;
}
