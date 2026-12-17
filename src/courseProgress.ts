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


/** Resolve a spoken Ukrainian student name, allowing first/last names in either directory order. */
export function matchStudentNameInTranscript(
  transcript: string,
  students: Array<{ name: string }>
): string | undefined {
  const tokenize = (value: string) =>
    value.toLowerCase().match(/[а-яіїєґa-z]+(?:['’ʼ-][а-яіїєґa-z]+)*/gu) || [];
  const transcriptTokens = tokenize(transcript);
  const containsSequence = (sequence: string[]) =>
    sequence.length > 0 && transcriptTokens.some((_, index) =>
      sequence.every((token, offset) => transcriptTokens[index + offset] === token)
    );

  const inflectedNameForms = (name: string) => {
    const forms = new Set([name]);
    if (name.endsWith('ія')) {
      const stem = name.slice(0, -2);
      [stem + 'ію', stem + 'ії', stem + 'іє'].forEach(form => forms.add(form));
    } else if (name.endsWith('я')) {
      const stem = name.slice(0, -1);
      [stem + 'ю', stem + 'ї', stem + 'є'].forEach(form => forms.add(form));
    } else if (name.endsWith('а')) {
      const stem = name.slice(0, -1);
      [stem + 'у', stem + 'и', stem + 'і', stem + 'о'].forEach(form => forms.add(form));
    }
    return Array.from(forms);
  };
  const hasInflectableEnding = (token: string) =>
    token.endsWith('а') || token.endsWith('я') || token.endsWith('ія');
  const likelySurnameEndings = [
    'енко', 'єнко', 'ко', 'ук', 'юк', 'чук', 'чак', 'як',
    'ов', 'ова', 'ев', 'єв', 'єва', 'ін', 'іна', 'ський',
    'цький', 'зький', 'ий'
  ];
  const looksLikeSurname = (token: string) =>
    likelySurnameEndings.some(ending => token.endsWith(ending));

  const directoryEntries = students.flatMap(student => {
    const nameTokens = tokenize(student.name);
    if (!nameTokens.length) return [];

    // Directory records may be "Ім'я Прізвище" or "Прізвище Ім'я".
    // Identify a declinable given name in either of the first two positions.
    const givenNameIndexes = new Set<number>();
    if (nameTokens.length === 1) {
      givenNameIndexes.add(0);
    } else {
      if (hasInflectableEnding(nameTokens[0]) || (!hasInflectableEnding(nameTokens[1]) && looksLikeSurname(nameTokens[1]))) {
        givenNameIndexes.add(0);
      }
      if (hasInflectableEnding(nameTokens[1])) {
        givenNameIndexes.add(1);
      }
      // For names that are not morphologically distinguishable, retain the
      // conventional first-token fallback; exact full-name matching is order-agnostic.
      if (!givenNameIndexes.size) givenNameIndexes.add(0);
    }

    const nameCandidates = Array.from(givenNameIndexes).map(nameIndex => {
      const forms = inflectedNameForms(nameTokens[nameIndex]);
      const otherNameParts = nameTokens.filter((_, index) => index !== nameIndex);
      const fullNameSequences = otherNameParts.length
        ? forms.flatMap(form => [[form, ...otherNameParts], [...otherNameParts, form]])
        : [];
      return {
        forms,
        fullNameMatched: fullNameSequences.some(containsSequence),
        firstNameMatched: forms.some(form => containsSequence([form]))
      };
    });

    return [{
      name: student.name,
      fullNameMatched: nameCandidates.some(candidate => candidate.fullNameMatched),
      firstNameMatched: nameCandidates.some(candidate => candidate.firstNameMatched),
      forms: nameCandidates.flatMap(candidate => candidate.forms)
    }];
  });

  // A full two-part match always wins; never fall back to a first-name-only
  // match when a different surname was spoken.
  const fullMatches = Array.from(new Set(
    directoryEntries.filter(entry => entry.fullNameMatched).map(entry => entry.name)
  ));
  if (fullMatches.length === 1) return fullMatches[0];
  if (fullMatches.length > 1) return undefined;

  const matchedFirstForms = new Set(
    directoryEntries.filter(entry => entry.firstNameMatched).flatMap(entry => entry.forms)
  );
  if (!matchedFirstForms.size) return undefined;

  // If a first-name form is immediately next to another non-command word,
  // treat that word as an attempted surname. Do not silently select by first name.
  const connectorWords = new Set([
    'запиши', 'записати', 'додай', 'додати', 'створи', 'створити',
    'заняття', 'урок', 'для', 'учень', 'учениця', 'учня', 'ученицю',
    'на', 'до', 'у', 'в', 'і', 'та', 'будь', 'ласка',
    'сьогодні', 'завтра', 'післязавтра', 'о', 'об', 'ранку', 'дня', 'вечора',
    'тривалістю', 'година', 'години', 'годин', 'годину', 'хвилин', 'хвилини', 'хвилину',
    'вартість', 'ціна', 'оплата', 'оренда', 'мотошкола', 'школа', 'тип', 'курс'
  ]);
  const hasAdjacentSecondNamePart = transcriptTokens.some((token, index) => {
    if (!matchedFirstForms.has(token)) return false;
    return [transcriptTokens[index - 1], transcriptTokens[index + 1]]
      .some(neighbor => neighbor !== undefined && !connectorWords.has(neighbor));
  });
  if (hasAdjacentSecondNamePart) return undefined;

  const firstNameMatches = Array.from(new Set(
    directoryEntries.filter(entry => entry.firstNameMatched).map(entry => entry.name)
  ));
  return firstNameMatches.length === 1 ? firstNameMatches[0] : undefined;
}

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
    group.forEach((lesson, index) => { numbers[lesson.id] = index; });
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
      // Completion of the initial package limit is not a closure; local courses stay active until manually closed.
      active: true
    };
  });
}
