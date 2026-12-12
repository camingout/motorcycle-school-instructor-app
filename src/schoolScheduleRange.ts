export type SchoolScheduleRangeSource = {
  intervals: readonly {
    dayOfWeek?: number;
    intervalType: string;
    startsAt: string;
    endsAt: string;
  }[];
};

function parseTimeMinutes(value: string): number | null {
  if (value === "24:00") return 24 * 60;
  const match = /^(?:([01]\d|2[0-3])):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Returns the union bounds of all connected schools' weekly work intervals. */
export function getSchoolScheduleBounds(
  schedules: readonly (SchoolScheduleRangeSource | null | undefined)[],
): { startHour: number; endHour: number } {
  let startHour = 7;
  let endHour = 20;

  for (const schedule of schedules) {
    for (const interval of schedule?.intervals ?? []) {
      if (interval.intervalType !== "work") continue;
      const start = parseTimeMinutes(interval.startsAt);
      const end = parseTimeMinutes(interval.endsAt);
      if (start === null || end === null || end <= start) continue;
      startHour = Math.min(startHour, Math.floor(start / 60));
      endHour = Math.max(endHour, Math.min(24, Math.ceil(end / 60)));
    }
  }

  return { startHour, endHour };
}
