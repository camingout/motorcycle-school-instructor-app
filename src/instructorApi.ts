import type { MobileSignInResult } from "./mobileAuth";

export type RemoteStudent = {
  id: string;
  fullName: string;
  phone: string | null;
  email?: string | null;
  telegram: string | null;
};

export type RemoteLesson = {
  id: string;
  studentId: string;
  studentName: string;
  studentCourseId: string | null;
  lessonTypeId: string | null;
  lessonTypeName: string;
  courseName: string | null;
  lessonNumber: number | null;
  courseTotal: number | null;
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  status: "scheduled" | "completed" | "cancelled" | "no_show";
  priceAmount: string | null;
  currency: string;
  notes: string | null;
};

type ApiError = { error?: string };

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  "https://motorcycle-school-instructo-git-108a0f-yuriis-projects-4fb2027f.vercel.app"
).replace(/\\/+$/, "");

async function request<T>(
  session: MobileSignInResult,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!session.accessToken || Date.parse(session.expiresAt) <= Date.now()) {
    throw new Error("Сесія Instructor Pro завершилася. Увійдіть знову.");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.accessToken}`,
      ...(init.headers || {}),
    },
  });

  const body = await response.json().catch(() => ({} as ApiError));
  if (!response.ok) {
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
    lessonTypeId?: string;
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
    durationMinutes?: number;
    status?: RemoteLesson["status"];
    notes?: string | null;
  },
) {
  const result = await request<{ lesson: RemoteLesson }>(
    session,
    `/api/private/lessons/${encodeURIComponent(lessonId)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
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
