export type CourseLessonNumberInput = {
  id: string;
  date: string;
  time: string;
  courseLessonNumber?: number;
};

/** Preserve explicit session ordinals and fill missing ones chronologically.
 * Course length is measured in hours, so the number of sessions is not bounded
 * by the course length (e.g. several 30-minute sessions can fit in one hour).
 */
export function assignCourseLessonNumbers(
  lessons: CourseLessonNumberInput[],
  totalLessons: number,
): Map<string, number> {
  if (!Number.isInteger(totalLessons) || totalLessons < 1 || totalLessons > 100) {
    throw new Error("Некоректна загальна тривалість курсу.");
  }

  const explicit = lessons
    .map(item => item.courseLessonNumber)
    .filter((value): value is number => value !== undefined);
  if (explicit.some(value => !Number.isInteger(value) || value < 1) ||
      new Set(explicit).size !== explicit.length) {
    throw new Error("Курс містить некоректні або повторювані номери занять.");
  }

  const reserved = new Set(explicit);
  const ordered = [...lessons].sort((a, b) =>
    a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id)
  );
  const result = new Map<string, number>();
  let nextNumber = 1;

  for (const item of ordered) {
    let number = item.courseLessonNumber;
    if (number === undefined) {
      while (reserved.has(nextNumber)) nextNumber++;
      number = nextNumber++;
      reserved.add(number);
    }
    result.set(item.id, number);
  }
  return result;
}
