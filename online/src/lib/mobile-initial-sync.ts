export type CourseLessonNumberInput = {
  id: string;
  date: string;
  time: string;
  courseLessonNumber?: number;
};

/** Preserve explicit lesson numbers and fill missing numbers chronologically without collisions. */
export function assignCourseLessonNumbers(
  lessons: CourseLessonNumberInput[],
  totalLessons: number,
): Map<string, number> {
  if (!Number.isInteger(totalLessons) || totalLessons < 1 || totalLessons > 100) {
    throw new Error("Некоректна загальна кількість занять курсу.");
  }
  if (lessons.length > totalLessons) {
    throw new Error("Курс містить більше занять, ніж передбачено програмою.");
  }

  const explicit = lessons
    .map(item => item.courseLessonNumber)
    .filter((value): value is number => value !== undefined);
  if (explicit.some(value => !Number.isInteger(value) || value < 1 || value > totalLessons) ||
      new Set(explicit).size !== explicit.length) {
    throw new Error("Курс містить некоректні або повторювані номери занять.");
  }

  const reserved = new Set(explicit);
  const available = Array.from({ length: totalLessons }, (_, index) => index + 1)
    .filter(value => !reserved.has(value));
  let nextAvailable = 0;
  const result = new Map<string, number>();
  const ordered = [...lessons].sort((a, b) =>
    a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id)
  );

  for (const item of ordered) {
    const number = item.courseLessonNumber ?? available[nextAvailable++];
    if (number === undefined) throw new Error("Не вдалося визначити номер кожного заняття курсу.");
    result.set(item.id, number);
  }
  if (new Set(result.values()).size !== lessons.length) {
    throw new Error("Курс містить повторювані номери занять.");
  }
  return result;
}

export type MobileSyncMappingState = {
  localRemoteId?: string | null;
  remoteLocalId?: string | null;
};

export type MobileSyncMappingAction = "insert" | "already-mapped" | "conflict";

/**
 * Keep mobile mappings one-to-one. A second local copy may resolve to a
 * canonical remote record that is already mapped to another local ID.
 */
export function getMobileSyncMappingAction(
  state: MobileSyncMappingState,
  remoteId: string,
): MobileSyncMappingAction {
  if (state.localRemoteId) {
    return state.localRemoteId === remoteId ? "already-mapped" : "conflict";
  }
  if (state.remoteLocalId) return "already-mapped";
  return "insert";
}
