import type { MobileSignInResult } from "./mobileAuth";

export type LocalSchoolForSync = {
  id: string; name: string; color?: string; active?: boolean;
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
export type InstructorCalendarProposalUpdate = {
  id: string;
  organizationId: string;
  lessonId: string;
  status: "pending" | "accepted" | "rejected" | "withdrawn" | "expired";
  proposedStartsAt: string;
  proposedEndsAt: string;
  expiresAt: string;
  version: number;
  updatedAt: string;
};
export type InstructorCalendarChanges = {
  lessons: InstructorCalendarLesson[];
  deletedLessonIds: InstructorCalendarDeletedLesson[];
  proposals?: InstructorCalendarProposalUpdate[];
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
};
export type LocalStudentForSync = {
  id: string; name: string; phone?: string; telegram?: string;
};
export type LocalLessonTypeForSync = {
  id: string; name: string; courseLength?: number; active?: boolean; archived?: boolean;
};
export type RemoteLessonType = {
  id: string; organizationId: string; organizationName: string; name: string;
  description: string | null; defaultDurationMinutes: number | null;
  priceAmount: string | null; currency: string; courseLength: number | null; isActive: boolean;
  /** Explicit branch IDs where this shared organization catalog item is available. */
  schoolIds: string[];
};
export type RemoteCourseTemplate = {
  id: string; organizationId: string; organizationName: string; lessonTypeId: string | null;
  name: string; totalLessons: number; description: string | null;
  priceAmount: string | null; currency: string; isActive: boolean; schoolIds: string[];
};
export async function fetchRemoteLearningCatalog(session: MobileSignInResult) {
  return request<{ lessonTypes: RemoteLessonType[]; courseTemplates: RemoteCourseTemplate[] }>(
    session,
    "/api/private/learning-catalog",
  );
}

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

export async function createInstructorCalendarProposal(
  session: MobileSignInResult,
  organizationId: string,
  lessonId: string,
  proposedStartsAt: string,
  proposedEndsAt: string,
) {
  return request<{
    proposal: { id: string; status: string; expiresAt: string; version: number };
  }>(session, "/api/private/instructor-calendar/proposals", {
    method: "POST",
    headers: { "X-Organization-ID": organizationId },
    body: JSON.stringify({ lessonId, proposedStartsAt, proposedEndsAt }),
  });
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
  organizationId: string,
  lessonId: string,
  patch: {
    startsAt?: string;
    endsAt?: string;
    durationMinutes?: number;
    status?: RemoteLesson["status"];
    notes?: string | null;
  },
) {
  const result = await request<{ lesson: RemoteLesson }>(
    session,
    `/api/private/lessons/${encodeURIComponent(lessonId)}`,
    { method: "PATCH", headers: { "X-Organization-ID": organizationId }, body: JSON.stringify(patch) },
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
  organizationId?: string,
) {
  const lessons = localLessons.map(lesson => {
    const start = localDateTime(lesson.date, lesson.time);
    const end = new Date(start.getTime() + lesson.duration * 60_000);
    return { ...lesson, startsAt: start.toISOString(), endsAt: end.toISOString() };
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
    ...(organizationId ? { headers: { "X-Organization-ID": organizationId } } : {}),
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

export type LessonSlotSettings = {
  organizationId: string;
  instructorId: string | null;
  schoolStepMinutes: number;
  instructorStepMinutes: number;
  effectiveStepMinutes: number;
};

export async function fetchLessonSlotSettings(session: MobileSignInResult, organizationId?: string) {
  const result = await request<LessonSlotSettings>(
    session,
    "/api/private/lessons/slot-settings",
    organizationId ? { headers: { "X-Organization-ID": organizationId } } : {},
  );
  return result;
}
