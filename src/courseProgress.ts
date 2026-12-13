export type CourseProgressLesson = {
  id: string;
  date: string;
  time: string;
  duration: number;
  student: string;
  type: string;
  typeId?: string;
  courseCycleId?: string;
  courseLessonNumber?: number;
  courseLengthSnapshot?: number;
  isServer?: boolean;
  organizationId?: string;
  status?: 'scheduled' | 'completed' | 'no_show' | 'cancelled' | 'needs_confirmation';
};

export type CourseProgressLessonType = {
  id: string;
  name: string;
  courseLength?: number;
};

export const normalizeStudentName = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();

export const lessonProgressUnits = (lesson: CourseProgressLesson) =>
  Math.round((lesson.duration / 60) * 10) / 10;

export const formatCourseUnits = (value: number) =>
  Number(value.toFixed(1)).toLocaleString(undefined, { maximumFractionDigits: 1 });

export function getLessonTypeForLesson(
  lesson: CourseProgressLesson,
  lessonTypes: CourseProgressLessonType[]
) {
  return lessonTypes.find(item => lesson.typeId && item.id === lesson.typeId)
    || lessonTypes.find(item => item.name === lesson.type);
}

export function renumberLocalCourseLessons<T extends CourseProgressLesson & { courseLessonNumber?: number; isServer?: boolean }>(
  lessons: T[],
): T[] {
  const groups = new Map<string, T[]>();
  for (const lesson of lessons) {
    if (lesson.isServer || !lesson.courseCycleId) continue;
    const group = groups.get(lesson.courseCycleId) ?? [];
    group.push(lesson);
    groups.set(lesson.courseCycleId, group);
  }

  const numbers = new Map<string, number>();
  for (const group of groups.values()) {
    group.sort((a, b) =>
      a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time) ||
      a.id.localeCompare(b.id)
    );
    group.forEach((lesson, index) => numbers.set(lesson.id, index + 1));
  }

  return lessons.map(lesson => {
    if (lesson.isServer || !lesson.courseCycleId) return lesson;
    const courseLessonNumber = numbers.get(lesson.id);
    return courseLessonNumber === undefined ? lesson : { ...lesson, courseLessonNumber };
  });
}

export type OneOffNumberingLesson = {
  id: string;
  date: string;
  time: string;
  student: string;
  status?: string;
  isServer?: boolean;
  organizationId?: string;
  isCourse?: boolean;
  isTrial?: boolean;
};

/** Number standalone sessions by scheduled date/time, within personal or school scope. */
export function getChronologicalOneOffLessonNumbers(lessons: OneOffNumberingLesson[]) {
  const groups = new Map<string, OneOffNumberingLesson[]>();
  for (const lesson of lessons) {
    if (lesson.isCourse || lesson.isTrial || ['cancelled', 'no_show'].includes(lesson.status || 'scheduled')) continue;
    const scope = lesson.isServer ? `server:${lesson.organizationId || ''}:` : 'personal:';
    const key = scope + normalizeStudentName(lesson.student);
    const group = groups.get(key) ?? [];
    group.push(lesson);
    groups.set(key, group);
  }

  const numbers: Record<string, number> = {};
  for (const group of groups.values()) {
    group.sort((a, b) =>
      a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time) ||
      a.id.localeCompare(b.id)
    );
    group.forEach((lesson, index) => { numbers[lesson.id] = index + 1; });
  }
  return numbers;
}

export function getCourseCycles(
  lessons: CourseProgressLesson[],
  lessonTypes: CourseProgressLessonType[],
  studentName: string
) {
  const groups = new Map<string, {
    id: string;
    type: string;
    typeId: string;
    length: number;
    lessons: CourseProgressLesson[];
  }>();

  lessons
    .filter(item => normalizeStudentName(item.student) === normalizeStudentName(studentName))
    .forEach(item => {
      const type = getLessonTypeForLesson(item, lessonTypes);
      const length = item.courseLengthSnapshot || type?.courseLength;
      if (!length || !type) return;

      const id = item.courseCycleId || `legacy-single-${item.id}`;
      if (!groups.has(id)) {
        groups.set(id, {
          id,
          type: type.name,
          typeId: type.id,
          length,
          lessons: []
        });
      }
      groups.get(id)!.lessons.push(item);
    });

  return Array.from(groups.values()).map(group => {
    const ordered = group.lessons.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.time.localeCompare(b.time) ||
        a.id.localeCompare(b.id)
    );

    const validLessons = ordered.filter(
      item => !['cancelled', 'no_show'].includes(item.status || 'scheduled')
    );

    const completed = validLessons
      .filter(item => item.status === 'completed')
      .reduce((total, item) => total + lessonProgressUnits(item), 0);

    const planned = validLessons.reduce(
      (total, item) => total + lessonProgressUnits(item),
      0
    );

    return {
      ...group,
      lessons: ordered,
      validLessons,
      completed: Math.round(completed * 10) / 10,
      planned: Math.round(planned * 10) / 10,
      active: completed < group.length
    };
  });
}
