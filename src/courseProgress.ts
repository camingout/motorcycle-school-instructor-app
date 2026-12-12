export type CourseProgressLesson = {
  id: string;
  date: string;
  time: string;
  duration: number;
  student: string;
  type: string;
  typeId?: string;
  courseCycleId?: string;
  courseLengthSnapshot?: number;
  courseNameSnapshot?: string;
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
          type: item.courseNameSnapshot || type.name,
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
