export type DemoLessonStatus = "scheduled" | "completed" | "cancelled" | "no_show";

export type DemoStudent = {
  id: string;
  fullName: string;
  phone: string;
};

export type DemoInstructor = { id: string; fullName: string };

export const demoInstructors: DemoInstructor[] = [
  { id: "demo-instructor-1", fullName: "Андрій Демо" },
  { id: "demo-instructor-2", fullName: "Олена Демо" },
];

export const demoBreaks = [{ startTime: "13:00", endTime: "14:00", label: "Перерва" }] as const;

export type DemoCourse = {
  id: string;
  studentId: string;
  name: string;
  totalLessons: number;
  /** Completed sessions before the lesson records included in this demo. */
  historicalCompletedLessons: number;
  /** Snapshot fields retained until the demo panels consume reducer-derived progress. */
  completedLessons: number;
  plannedLessons: number;
};

export type DemoLesson = {
  id: string;
  /** Null for earlier sample lessons whose instructor was not specified. */
  instructorId?: string | null;
  studentId: string;
  courseId: string | null;
  date: string;
  startTime: string;
  durationMinutes: number;
  trainingUnits?: number | null;
  hourlyRate?: number | null;
  lessonTypeName: string;
  status: DemoLessonStatus;
  notes: string | null;
  /** Derived reservation; completed lesson numbers are retained by the reducer. */
  courseLessonNumber: number | null;
};

/** Fixtures use a day in the current demo month; reducer initialization makes it a concrete date. */
export type DemoLessonSeed = Omit<DemoLesson, "date" | "courseLessonNumber"> & { day: number };

export const demoStudents: DemoStudent[] = [
  { id: "demo-student-anna", fullName: "Анна Коваль", phone: "+380 00 000 00 01" },
  { id: "demo-student-maksym", fullName: "Максим Бондар", phone: "+380 00 000 00 02" },
  { id: "demo-student-iryna", fullName: "Ірина Мельник", phone: "+380 00 000 00 03" },
  { id: "demo-student-danylo", fullName: "Данило Шевченко", phone: "+380 00 000 00 04" },
];

export const demoCourses: DemoCourse[] = [
  { id: "demo-course-anna", studentId: "demo-student-anna", name: "Базовий курс водіння", totalLessons: 10, historicalCompletedLessons: 3, completedLessons: 4, plannedLessons: 6 },
  { id: "demo-course-maksym", studentId: "demo-student-maksym", name: "Впевнене керування", totalLessons: 8, historicalCompletedLessons: 5, completedLessons: 6, plannedLessons: 2 },
  { id: "demo-course-iryna", studentId: "demo-student-iryna", name: "Підготовка до іспиту", totalLessons: 6, historicalCompletedLessons: 2, completedLessons: 2, plannedLessons: 4 },
];

export const demoLessons: DemoLessonSeed[] = [
  { id: "demo-lesson-01", studentId: "demo-student-anna", courseId: "demo-course-anna", day: 2, startTime: "09:00", durationMinutes: 60, lessonTypeName: "Практичне заняття", status: "completed", notes: "Вправи на майданчику" },
  { id: "demo-lesson-02", studentId: "demo-student-maksym", courseId: "demo-course-maksym", day: 4, startTime: "11:00", durationMinutes: 90, lessonTypeName: "Міський рух", status: "completed", notes: null },
  { id: "demo-lesson-03", studentId: "demo-student-iryna", courseId: "demo-course-iryna", day: 6, startTime: "10:00", durationMinutes: 60, lessonTypeName: "Практичне заняття", status: "scheduled", notes: null },
  { id: "demo-lesson-04", studentId: "demo-student-danylo", courseId: null, day: 8, startTime: "14:00", durationMinutes: 60, lessonTypeName: "Ознайомче заняття", status: "scheduled", notes: "Перше заняття" },
  { id: "demo-lesson-05", studentId: "demo-student-anna", courseId: "demo-course-anna", day: 11, startTime: "09:30", durationMinutes: 90, lessonTypeName: "Міський рух", status: "scheduled", notes: null },
  { id: "demo-lesson-06", studentId: "demo-student-maksym", courseId: "demo-course-maksym", day: 13, startTime: "12:00", durationMinutes: 60, lessonTypeName: "Практичне заняття", status: "scheduled", notes: null },
  { id: "demo-lesson-07", studentId: "demo-student-iryna", courseId: "demo-course-iryna", day: 16, startTime: "10:00", durationMinutes: 90, lessonTypeName: "Підготовка до іспиту", status: "scheduled", notes: "Маршрут іспиту" },
  { id: "demo-lesson-08", studentId: "demo-student-danylo", courseId: null, day: 18, startTime: "15:00", durationMinutes: 60, lessonTypeName: "Практичне заняття", status: "cancelled", notes: null },
  { id: "demo-lesson-09", studentId: "demo-student-anna", courseId: "demo-course-anna", day: 21, startTime: "09:00", durationMinutes: 60, lessonTypeName: "Практичне заняття", status: "scheduled", notes: null },
  { id: "demo-lesson-10", studentId: "demo-student-maksym", courseId: "demo-course-maksym", day: 24, startTime: "11:30", durationMinutes: 90, lessonTypeName: "Міський рух", status: "scheduled", notes: null },
  { id: "demo-lesson-11", studentId: "demo-student-iryna", courseId: "demo-course-iryna", day: 27, startTime: "10:00", durationMinutes: 60, lessonTypeName: "Практичне заняття", status: "no_show", notes: null },
];


/** Localizes sample labels while preserving stable IDs and underlying demo values. */
export function localizeDemoText(value: string | null | undefined, locale: "uk" | "en"): string {
  if (!value || locale === "uk") return value ?? "";
  const translations: Record<string, string> = {
    "Анна Коваль": "Anna Koval", "Максим Бондар": "Maksym Bondar", "Ірина Мельник": "Iryna Melnyk", "Данило Шевченко": "Danylo Shevchenko",
    "Андрій Демо": "Andrii Demo", "Олена Демо": "Olena Demo", "Базовий курс водіння": "Basic Riding Course", "Впевнене керування": "Confident Riding",
    "Підготовка до іспиту": "Exam Preparation", "Практичне заняття": "Practical Lesson", "Міський рух": "City Riding", "Ознайомче заняття": "Introductory Lesson",
    "Вправи на майданчику": "Practice-ground exercises", "Перше заняття": "First lesson", "Маршрут іспиту": "Exam route", "Центральна філія": "Central Branch",
    "Північна філія": "North Branch", "Навчальний майданчик": "Training Ground", "Перерва": "Break"
  };
  return translations[value] ?? value;
}
