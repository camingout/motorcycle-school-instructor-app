export type ChronologicalCourseLesson = {
  id: string;
  startsAt: Date | string;
};

function timestamp(value: Date | string) {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

/** Assign stable 1-based session ordinals by scheduled start, never creation order. */
export function getChronologicalCourseLessonNumbers(
  lessons: ChronologicalCourseLesson[],
): Array<{ id: string; lessonNumber: number }> {
  return [...lessons]
    .sort((a, b) => timestamp(a.startsAt) - timestamp(b.startsAt) || a.id.localeCompare(b.id))
    .map((lesson, index) => ({ id: lesson.id, lessonNumber: index + 1 }));
}
