export function snapCalendarTapTime(time: string, stepMinutes: number): string {
  const [hour, minute] = time.split(':').map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return time;
  }
  // With no configured step, a calendar tap still starts a lesson on the hour.
  const interval = stepMinutes === 0 ? 60 : [15, 30, 60].includes(stepMinutes) ? stepMinutes : 60;
  const snapped = Math.floor((hour * 60 + minute) / interval) * interval;
  return `${String(Math.floor(snapped / 60)).padStart(2, '0')}:${String(snapped % 60).padStart(2, '0')}`;
}
