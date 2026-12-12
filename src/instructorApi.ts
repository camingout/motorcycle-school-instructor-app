import type { MobileSignInResult } from "./mobileAuth";

export type LocalSchoolForSync = {
  id: string; name: string; color?: string; active?: boolean;
  schoolId?: string; organizationId?: string;
};
export type InstructorDirectorySchool = {
  id: string;
  schoolId: string;
  organizationId: string;
  organizationName: string;
  name: string;
  color: string;
  active: boolean;
  source: "organization";
};
export type InstructorCalendarDeletedLesson = {
  id: string;
  organizationId: string;
  localLessonId: string | null;
};
export type InstructorCalendarChanges = {
  lessons: InstructorCalendarLesson[];
  deletedLessonIds: InstructorCalendarDeletedLesson[];
  serverTime: string;
};
export type InstructorCalendarLesson = {
  id: string;
  organizationId: string;
  localLessonId: string | null;
  organizationName: string;
  studentId: string;
  studentName: string;
  studentPhone: string | null;
  studentCourseId: string | null;
  lessonTypeId: string | null;
  lessonTypeName: string;
  courseName: string | null;
  lessonNumber: number | null;
  courseTotal: number | null;
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  status: string;
  priceAmount: string | null;
  currency: string;
  notes: string | null;
  schoolName: string | null;
  schoolId: string | null;
  schoolColor: string | null;
  rentAmount: string | null;
  paymentReceived: boolean;
  receivedAmount: string | null;
};
export type RemoteStudent = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  telegram: string | null;
  localId: string | null;
  latestSchoolName: string | null;
  latestSchoolColor: string | null;
};
export type LocalStudentForSync = {
  id: string; name: string; phone?: string; telegram?: string;
};
export type LocalLessonTypeForSync = {
  id: string; name: string; courseLength?: number; active?: boolean; archived?: boolean;
};
export type LocalLessonForSync = {
  id: string; date: string; time: string; duration: number; student: string;
  school?: string; schoolId?: string; color?: string; type: string; typeId?: string; price?: string;
  rent?: string; comment?: string; studentPhone?: string; status?: string; courseCycleId?: string;
  courseLessonNumber?: number; courseLengthSnapshot?: number;
  paymentReceived?: boolean; receivedAmount?: string;
};
export type LocalCoursePaymentForSync = {
  paidLessons: number; closed?: boolean;
};

type ApiError = { error?: string };

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  "https://motorcycle-school-instructor-app.vercel.app"
).replace(/\/+$/, "");

async function request<T>(
  session: MobileSignInResult,
  path: string,
  init: RequestInit = {},
  diagnosticStage = `${init.method || "GET"} ${path}`,
): Promise<T> {
  if (!session.accessToken || Date.parse(session.expiresAt) <= Date.now()) {
    throw new Error("Сесія Instructor Pro завершилася. Увійдіть знову.");
  }

  if (!session.activeOrganizationId) {
    throw new Error("Оберіть організацію для синхронізації.");
  }

  const startedAt = Date.now();
  console.info("[Instructor Pro sync]", "request started", { stage: diagnosticStage });

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
        "X-Organization-Id": session.activeOrganizationId,
        ...(init.headers || {}),
      },
    });
  } catch (error) {
    console.error("[Instructor Pro sync]", "network request failed", {
      stage: diagnosticStage,
      elapsedMs: Date.now() - startedAt,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw error;
  }

  console.info("[Instructor Pro sync]", "response received", {
    stage: diagnosticStage,
    status: response.status,
    elapsedMs: Date.now() - startedAt,
  });

  const body = await response.json().catch(() => ({} as ApiError));
  if (!response.ok) {
    console.error("[Instructor Pro sync]", "API returned an error", {
      stage: diagnosticStage,
      status: response.status,
    });
    const message = typeof body?.error === "string"
      ? body.error
      : `Помилка Instructor Pro API (${response.status})`;
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return body as T;
}

export async function fetchRemoteStudents(session: MobileSignInResult) {
  const result = await request<{ students: RemoteStudent[] }>(session, "/api/private/students");
  return result.students;
}

export async function createRemoteStudent(
  session: MobileSignInResult,
  student: { fullName: string; phone?: string; telegram?: string },
) {
  const result = await request<{ student: RemoteStudent }>(session, "/api/private/students", {
    method: "POST",
    body: JSON.stringify(student),
  });
  return result.student;
}

export async function updateRemoteStudent(
  session: MobileSignInResult,
  student: { id: string; fullName: string; phone?: string; telegram?: string },
) {
  const result = await request<{ student: RemoteStudent }>(session, "/api/private/students", {
    method: "PUT",
    body: JSON.stringify(student),
  });
  return result.student;
}

export async function fetchInstructorDirectory(session: MobileSignInResult) {
  const result = await request<{ schools: InstructorDirectorySchool[] }>(
    session,
    "/api/private/instructor-directory",
  );
  return result.schools;
}

export async function updateInstructorSchoolColor(
  session: MobileSignInResult,
  school: { organizationId: string; schoolId: string; color: string },
) {
  return request<{ updated: boolean; organizationId: string; schoolId: string; color: string }>(
    session,
    "/api/private/instructor-directory",
    { method: "PATCH", body: JSON.stringify(school) },
  );
}

export async function fetchInstructorCalendarChanges(
  session: MobileSignInResult,
  since?: string,
): Promise<InstructorCalendarChanges> {
  const params = new URLSearchParams();
  if (since) params.set("since", since);
  const query = params.toString();
  return request<InstructorCalendarChanges>(
    session,
    `/api/private/instructor-calendar${query ? `?${query}` : ""}`,
  );
}

export async function fetchAllInstructorCalendarChanges(
  session: MobileSignInResult,
  since?: string,
): Promise<InstructorCalendarChanges> {
  const params = new URLSearchParams({ scope: "all" });
  if (since) params.set("since", since);
  return request<InstructorCalendarChanges>(
    session,
    `/api/private/instructor-calendar?${params.toString()}`,
  );
}

export async function fetchInstructorCalendar(
  session: MobileSignInResult,
  from?: string,
  to?: string,
) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  const result = await request<{ lessons: InstructorCalendarLesson[] }>(
    session,
    `/api/private/instructor-calendar${query ? `?${query}` : ""}`,
  );
  return result.lessons;
}

export async function fetchRemoteLessons(
  session: MobileSignInResult,
  from?: string,
  to?: string,
) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  const result = await request<{ lessons: RemoteLesson[] }>(
    session,
    `/api/private/lessons${query ? `?${query}` : ""}`,
  );
  return result.lessons;
}

export async function createRemoteLesson(
  session: MobileSignInResult,
  lesson: {
    studentId: string;
    startsAt: string;
    endsAt: string;
    durationMinutes: number;
    lessonTypeName: string;
    status?: RemoteLesson["status"];
    notes?: string;
    priceAmount?: number;
  },
) {
  const result = await request<{ lesson: Pick<RemoteLesson, "id" | "startsAt" | "endsAt" | "status"> }>(
    session,
    "/api/private/lessons",
    { method: "POST", body: JSON.stringify(lesson) },
  );
  return result.lesson;
}

export async function updateRemoteLesson(
  session: MobileSignInResult,
  lessonId: string,
  patch: {
    startsAt?: string;
    endsAt?: string;
    status?: RemoteLesson["status"];
    paymentReceived?: boolean;
  },
  organizationId = session.activeOrganizationId,
) {
  if (!organizationId) throw new Error("Оберіть організацію для зміни заняття.");
  const result = await request<{ lesson: RemoteLesson }>(
    session,
    `/api/private/lessons/${encodeURIComponent(lessonId)}`,
    { method: "PATCH", headers: { "X-Organization-Id": organizationId }, body: JSON.stringify(patch) },
  );
  return result.lesson;
}

export async function deleteRemoteLesson(session: MobileSignInResult, lessonId: string) {
  return request<{ deleted: boolean; lessonId: string }>(
    session,
    `/api/private/lessons/${encodeURIComponent(lessonId)}`,
    { method: "DELETE" },
  );
}

const normalizeName = (value: string) =>
  value.trim().normalize("NFKC").replace(/\\s+/g, " ").toLocaleLowerCase();

/** Resolve a lesson's canonical school UUID without guessing across organizations or duplicate names. */
export function resolveLocalLessonSchoolId(
  lesson: Pick<LocalLessonForSync, "school" | "schoolId">,
  localSchools: LocalSchoolForSync[],
  organizationId: string,
): string | null {
  const eligible = localSchools.filter(school =>
    school.active !== false &&
    typeof school.schoolId === "string" &&
    !!school.schoolId &&
    (!school.organizationId || school.organizationId === organizationId)
  );
  if (lesson.schoolId) {
    const direct = eligible.find(school => school.schoolId === lesson.schoolId);
    if (direct) return direct.schoolId!;
  }
  const name = normalizeName(lesson.school || "");
  if (!name) return null;
  const matches = eligible.filter(school => normalizeName(school.name) === name);
  return matches.length === 1 ? matches[0].schoolId! : null;
}

function localDateTime(date: string, time: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

export async function uploadLocalDataToCloud(
  session: MobileSignInResult,
  localSchools: LocalSchoolForSync[],
  localStudents: LocalStudentForSync[],
  localTypes: LocalLessonTypeForSync[],
  localLessons: LocalLessonForSync[],
  coursePayments: Record<string, LocalCoursePaymentForSync>,
  preview = false,
) {
  const organizationId = session.activeOrganizationId;
  if (!organizationId) throw new Error("Оберіть організацію для синхронізації.");
  const lessons = localLessons.map(lesson => {
    const schoolId = resolveLocalLessonSchoolId(lesson, localSchools, organizationId);
    if (!schoolId) {
      throw new Error("Не вдалося визначити школу/філію для заняття " + lesson.id +
        ". Оновіть довідник шкіл і перевірте, чи назва школи в занятті відповідає філії організації.");
    }
    const start = localDateTime(lesson.date, lesson.time);
    const end = new Date(start.getTime() + lesson.duration * 60_000);
    // Organization ownership comes from the authenticated session; schoolId is resolved against its loaded directory.
    return {
      id: lesson.id, date: lesson.date, time: lesson.time, duration: lesson.duration, student: lesson.student,
      school: lesson.school, schoolId, color: lesson.color, type: lesson.type, typeId: lesson.typeId, price: lesson.price,
      rent: lesson.rent, comment: lesson.comment, studentPhone: lesson.studentPhone, status: lesson.status,
      courseCycleId: lesson.courseCycleId, courseLessonNumber: lesson.courseLessonNumber,
      courseLengthSnapshot: lesson.courseLengthSnapshot, paymentReceived: lesson.paymentReceived,
      receivedAmount: lesson.receivedAmount, startsAt: start.toISOString(), endsAt: end.toISOString(),
    };
  });
  const stage = preview ? "initial-sync-preview" : "initial-sync-import";
  console.info("[Instructor Pro sync]", "sync payload prepared", { stage });

  return request<{
    success: boolean;
    summary: {
      schoolsCreated: number; studentsCreated: number; lessonTypesCreated: number;
      courseTemplatesCreated: number; studentCoursesCreated: number; lessonsCreated: number;
      paymentsCreated: number; alreadySynced: number;
    };
  }>(session, "/api/private/initial-sync", {
    method: "POST",
    body: JSON.stringify({
      schools: localSchools,
      students: localStudents,
      lessonTypes: localTypes,
      lessons,
      coursePayments,
      ...(preview ? { preview: true } : {}),
    }),
  }, stage);
}
