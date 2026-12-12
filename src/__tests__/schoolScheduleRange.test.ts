import { getSchoolScheduleBounds } from "../schoolScheduleRange";

describe("getSchoolScheduleBounds", () => {
  it("keeps the agreed 07:00–20:00 minimum when no branch schedules exist", () => {
    expect(getSchoolScheduleBounds([])).toEqual({ startHour: 7, endHour: 20 });
    expect(getSchoolScheduleBounds([null])).toEqual({ startHour: 7, endHour: 20 });
  });

  it("unions the earliest and latest work hours across branches and weekdays", () => {
    expect(getSchoolScheduleBounds([
      { intervals: [
        { dayOfWeek: 1, intervalType: "work", startsAt: "06:30", endsAt: "18:00" },
        { dayOfWeek: 2, intervalType: "break", startsAt: "12:00", endsAt: "13:00" },
      ] },
      { intervals: [
        { dayOfWeek: 5, intervalType: "work", startsAt: "09:00", endsAt: "21:15" },
      ] },
    ])).toEqual({ startHour: 6, endHour: 22 });
  });

  it("does not let break intervals widen the calendar", () => {
    expect(getSchoolScheduleBounds([
      { intervals: [
        { dayOfWeek: 1, intervalType: "work", startsAt: "08:00", endsAt: "17:00" },
        { dayOfWeek: 1, intervalType: "break", startsAt: "06:00", endsAt: "23:00" },
      ] },
    ])).toEqual({ startHour: 7, endHour: 20 });
  });

  it("supports a schedule ending at midnight", () => {
    expect(getSchoolScheduleBounds([
      { intervals: [{ dayOfWeek: 6, intervalType: "work", startsAt: "18:00", endsAt: "24:00" }] },
    ])).toEqual({ startHour: 7, endHour: 24 });
  });

  it("ignores malformed intervals", () => {
    expect(getSchoolScheduleBounds([
      { intervals: [{ dayOfWeek: 0, intervalType: "work", startsAt: "25:00", endsAt: "26:00" }] },
    ])).toEqual({ startHour: 7, endHour: 20 });
  });
});
