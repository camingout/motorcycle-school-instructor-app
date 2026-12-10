export type SchedulingConflictLesson = {
  id: string;
  time: string;
  duration: number;
  isServer?: boolean;
  school?: string;
  student?: string;
};

export function findOverlappingLessons(
  lessons: readonly SchedulingConflictLesson[],
  startTime: string,
  duration: number,
  excludedId?: string,
): { local: SchedulingConflictLesson[]; remote: SchedulingConflictLesson[] } {
  const [hours, minutes] = startTime.split(":").map(Number);
  const start = hours * 60 + minutes;
  const end = start + duration;

  const overlapping = lessons.filter((lesson) => {
    if (lesson.id === excludedId) return false;
    const [otherHours, otherMinutes] = lesson.time.split(":").map(Number);
    const otherStart = otherHours * 60 + otherMinutes;
    const otherEnd = otherStart + lesson.duration;
    return start < otherEnd && end > otherStart;
  });

  return {
    local: overlapping.filter((lesson) => !lesson.isServer),
    remote: overlapping.filter((lesson) => lesson.isServer === true),
  };
}
