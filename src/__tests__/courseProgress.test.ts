import {
  lessonProgressUnits,
  formatCourseUnits,
  normalizeStudentName,
  matchStudentNameInTranscript,
  getCourseCycles,
  renumberLocalCourseLessons,
  getChronologicalOneOffLessonNumbers,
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


describe('matchStudentNameInTranscript', () => {
  const students = [
    { name: 'Олена Коваль' },
    { name: 'Марія Шевченко' },
  ];

  test.each([
    ['запиши Олена', 'Олена Коваль'],
    ['запиши Олену на завтра', 'Олена Коваль'],
    ['заняття для Олени', 'Олена Коваль'],
    ['запиши Марія', 'Марія Шевченко'],
    ['запиши Марію', 'Марія Шевченко'],
  ])('resolves "%s" to the canonical directory name', (transcript, expected) => {
    expect(matchStudentNameInTranscript(transcript, students)).toBe(expected);
  });

  test('uses a full name to disambiguate students with the same first name', () => {
    expect(matchStudentNameInTranscript('запиши Олену Іваненко', [
      { name: 'Олена Петренко' },
      { name: 'Олена Іваненко' },
    ])).toBe('Олена Іваненко');
  });

  test.each([
    ['запиши Коваль Олену', 'Олена Коваль'],
    ['запиши Коваль Олену на завтра', 'Олена Коваль'],
    ['заняття для Шевченко Марії', 'Марія Шевченко'],
  ])('matches a full name in reverse order: "%s"', (transcript, expected) => {
    expect(matchStudentNameInTranscript(transcript, students)).toBe(expected);
  });

  test('matches an inflected first name when the directory stores surname first', () => {
    expect(matchStudentNameInTranscript('Запиши Коваль Олену', [
      { name: 'Коваль Олена' },
    ])).toBe('Коваль Олена');
  });

  test('matches both directory orders for the same spoken full name', () => {
    expect(matchStudentNameInTranscript('Запиши Коваль Олену', [
      { name: 'Олена Коваль' },
    ])).toBe('Олена Коваль');
    expect(matchStudentNameInTranscript('Запиши Коваль Олену', [
      { name: 'Коваль Олена' },
    ])).toBe('Коваль Олена');
  });

  test('matches a reversed directory entry with a different inflected first name', () => {
    expect(matchStudentNameInTranscript('Заняття для Шевченко Марії', [
      { name: 'Шевченко Марія' },
    ])).toBe('Шевченко Марія');
  });

  test('does not match a different surname when the directory stores surname first', () => {
    expect(matchStudentNameInTranscript('Запиши Іваненко Олену', [
      { name: 'Коваль Олена' },
    ])).toBeUndefined();
  });

  test('does not treat a surname as a first name in a surname-first directory entry', () => {
    expect(matchStudentNameInTranscript('Запиши Коваль', [
      { name: 'Коваль Олена' },
    ])).toBeUndefined();
  });

  test('does not fall back to a first name when a different surname was spoken', () => {
    expect(matchStudentNameInTranscript('запиши Олену Іваненко', [
      { name: 'Олена Коваль' },
    ])).toBeUndefined();
  });

  test('does not fall back to a first name when a reversed surname does not match', () => {
    expect(matchStudentNameInTranscript('запиши Петренко Олену', [
      { name: 'Олена Коваль' },
    ])).toBeUndefined();
  });

  test('does not guess when only an ambiguous first name is spoken', () => {
    expect(matchStudentNameInTranscript('запиши Олену', [
      { name: 'Олена Петренко' },
      { name: 'Олена Іваненко' },
    ])).toBeUndefined();
  });

  test('does not match a similar but different name by prefix', () => {
    expect(matchStudentNameInTranscript('запиши Оленко', [
      { name: 'Олена Коваль' },
    ])).toBeUndefined();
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

describe('chronological lesson numbering', () => {
  test('renumbers local course sessions when an earlier session is inserted', () => {
    const lessons = [
      { id: 'late', date: '2026-12-14', time: '16:00', duration: 60, student: 'Іван', type: 'Курс', courseCycleId: 'course-1', courseLessonNumber: 1 },
      { id: 'early', date: '2026-12-03', time: '16:00', duration: 60, student: 'Іван', type: 'Курс', courseCycleId: 'course-1', courseLessonNumber: 2 },
      { id: 'inserted', date: '2026-12-09', time: '16:00', duration: 60, student: 'Іван', type: 'Курс', courseCycleId: 'course-1', courseLessonNumber: 3 },
    ];
    const result = renumberLocalCourseLessons(lessons);
    expect(result.map(item => [item.id, item.courseLessonNumber])).toEqual([
      ['late', 3], ['early', 1], ['inserted', 2],
    ]);
  });

  test('does not renumber server-owned course sessions in local storage', () => {
    const lessons = [
      { id: 'remote', date: '2026-12-01', time: '09:00', duration: 60, student: 'Іван', type: 'Курс', courseCycleId: 'remote-course', courseLessonNumber: 8, isServer: true },
      { id: 'local', date: '2026-12-02', time: '09:00', duration: 60, student: 'Іван', type: 'Курс', courseCycleId: 'local-course', courseLessonNumber: 4 },
    ];
    const result = renumberLocalCourseLessons(lessons);
    expect(result.map(item => item.courseLessonNumber)).toEqual([8, 1]);
  });

  test('numbers one-off sessions chronologically and keeps personal and school scopes separate', () => {
    const result = getChronologicalOneOffLessonNumbers([
      { id: 'school-late', date: '2026-12-14', time: '16:00', student: 'Іван', isServer: true, organizationId: 'org-1' },
      { id: 'personal-early', date: '2026-12-03', time: '16:00', student: 'Іван' },
      { id: 'school-early', date: '2026-12-03', time: '16:00', student: 'Іван', isServer: true, organizationId: 'org-1' },
      { id: 'personal-late', date: '2026-12-14', time: '16:00', student: 'Іван' },
      { id: 'cancelled', date: '2026-12-07', time: '16:00', student: 'Іван', status: 'cancelled' },
      { id: 'no-show', date: '2026-12-08', time: '16:00', student: 'Іван', status: 'no_show' },
      { id: 'trial', date: '2026-12-08', time: '16:00', student: 'Іван', isTrial: true },
    ]);
    expect(result).toEqual({
      'personal-early': 0, 'personal-late': 1,
      'school-early': 0, 'school-late': 1,
    });
  });
});
