import {
  lessonProgressUnits,
  formatCourseUnits,
  normalizeStudentName,
  getCourseCycles,
  type CourseProgressLesson,
  type CourseProgressLessonType
} from '../courseProgress';

const lessonTypes: CourseProgressLessonType[] = [
  { id: 'course10', name: 'Основний курс', courseLength: 10 }
];

const makeLesson = (
  id: string,
  duration: number,
  status: CourseProgressLesson['status'] = 'scheduled',
  extra: Partial<CourseProgressLesson> = {}
): CourseProgressLesson => ({
  id,
  date: '2026-12-01',
  time: '10:00',
  duration,
  student: 'Тестовий Учень',
  type: 'Основний курс',
  typeId: 'course10',
  courseCycleId: 'cycle1',
  status,
  ...extra
});

describe('lessonProgressUnits', () => {
  test.each([
    [30, 0.5],
    [60, 1],
    [90, 1.5],
    [120, 2]
  ])('%i minutes equals %i course units', (duration, expected) => {
    expect(lessonProgressUnits(makeLesson('1', duration))).toBe(expected);
  });
});

describe('formatCourseUnits', () => {
  test('formats whole numbers without decimal places', () => {
    expect(formatCourseUnits(3)).toBe('3');
  });

  test('preserves one decimal place when needed', () => {
    expect(formatCourseUnits(1.5)).toMatch(/^1[.,]5$/);
  });
});

describe('normalizeStudentName', () => {
  test('ignores case and repeated whitespace', () => {
    expect(normalizeStudentName('  Іван   Петренко ')).toBe(
      normalizeStudentName('іван петренко')
    );
  });
});

describe('getCourseCycles', () => {
  test('counts completed and planned fractional units correctly', () => {
    const lessons = [
      makeLesson('1', 90, 'completed'),
      makeLesson('2', 60, 'scheduled'),
      makeLesson('3', 30, 'completed')
    ];

    const [cycle] = getCourseCycles(lessons, lessonTypes, 'Тестовий Учень');

    expect(cycle.completed).toBe(2);
    expect(cycle.planned).toBe(3);
    expect(cycle.active).toBe(true);
  });

  test('excludes cancelled and no-show lessons from progress', () => {
    const lessons = [
      makeLesson('1', 60, 'completed'),
      makeLesson('2', 120, 'cancelled'),
      makeLesson('3', 90, 'no_show')
    ];

    const [cycle] = getCourseCycles(lessons, lessonTypes, 'Тестовий Учень');

    expect(cycle.completed).toBe(1);
    expect(cycle.planned).toBe(1);
    expect(cycle.validLessons).toHaveLength(1);
  });

  test('groups lessons by course cycle', () => {
    const lessons = [
      makeLesson('1', 60, 'completed', { courseCycleId: 'cycle1' }),
      makeLesson('2', 60, 'scheduled', { courseCycleId: 'cycle2' })
    ];

    const cycles = getCourseCycles(lessons, lessonTypes, 'Тестовий Учень');

    expect(cycles).toHaveLength(2);
    expect(cycles.map(cycle => cycle.id)).toEqual(['cycle1', 'cycle2']);
  });

  test('uses legacy single-lesson grouping when cycle ID is absent', () => {
    const lessons = [
      makeLesson('legacy1', 60, 'completed', { courseCycleId: undefined })
    ];

    const [cycle] = getCourseCycles(lessons, lessonTypes, 'Тестовий Учень');

    expect(cycle.id).toBe('legacy-single-legacy1');
  });

  test('uses course length snapshot when available', () => {
    const lessons = [
      makeLesson('1', 60, 'completed', { courseLengthSnapshot: 15 })
    ];

    const [cycle] = getCourseCycles(lessons, lessonTypes, 'Тестовий Учень');

    expect(cycle.length).toBe(15);
    expect(cycle.active).toBe(true);
  });

  test('marks a course inactive when completed progress reaches its length', () => {
    const lessons = Array.from({ length: 10 }, (_, index) =>
      makeLesson(String(index + 1), 60, 'completed')
    );

    const [cycle] = getCourseCycles(lessons, lessonTypes, 'Тестовий Учень');

    expect(cycle.completed).toBe(10);
    expect(cycle.active).toBe(false);
  });

  test('does not include lessons belonging to another student', () => {
    const lessons = [
      makeLesson('1', 60, 'completed'),
      makeLesson('2', 120, 'completed', { student: 'Інший Учень' })
    ];

    const [cycle] = getCourseCycles(lessons, lessonTypes, 'Тестовий Учень');

    expect(cycle.completed).toBe(1);
    expect(cycle.planned).toBe(1);
  });
});
