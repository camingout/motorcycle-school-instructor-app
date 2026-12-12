import { snapCalendarTapTime } from '../calendarTime';

describe('snapCalendarTapTime', () => {
  it('snaps every quarter-hour cell to the hour when no step is configured', () => {
    expect(snapCalendarTapTime('10:00', 0)).toBe('10:00');
    expect(snapCalendarTapTime('10:15', 0)).toBe('10:00');
    expect(snapCalendarTapTime('10:30', 0)).toBe('10:00');
    expect(snapCalendarTapTime('10:45', 0)).toBe('10:00');
  });

  it('snaps every quarter-hour cell to the hour for a 60-minute step', () => {
    expect(snapCalendarTapTime('10:45', 60)).toBe('10:00');
  });

  it('maps the four quarter-hour cells to the nearest lower half-hour slot', () => {
    expect(snapCalendarTapTime('10:00', 30)).toBe('10:00');
    expect(snapCalendarTapTime('10:15', 30)).toBe('10:00');
    expect(snapCalendarTapTime('10:30', 30)).toBe('10:30');
    expect(snapCalendarTapTime('10:45', 30)).toBe('10:30');
  });

  it('preserves quarter-hour slots for a 15-minute step', () => {
    expect(snapCalendarTapTime('10:45', 15)).toBe('10:45');
  });

  it('returns invalid time strings unchanged', () => {
    expect(snapCalendarTapTime('25:70', 0)).toBe('25:70');
  });
});
