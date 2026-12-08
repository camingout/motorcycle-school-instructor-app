import type { MobileSignInResult } from "./mobileAuth";

export type LocalStudentForSync = {
  id: string;
  name: string;
  phone?: string;
  telegram?: string;
};

export type LocalLessonForSync = {
  id: string;
  date: string;
  time: string;
  duration: number;
  student: string;
  type: string;
  price?: string;
  comment?: string;
  status?: string;
};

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

const normalizeName = (value: string) =>
  value.trim().normalize("NFKC").replace(/\\s+/g, " ").toLocaleLowerCase();

function localDateTime(date: string, time: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function phoneForApi(value?: string) {
  const trimmed = (value || "").trim();
  if (!trimmed) return undefined;
  const compact = trimmed.replace(/[\\s()-]/g, "");
  return /^\\+[1-9]\\d{6,14}$/.test(compact) ? compact : undefined;
}

/**
 * First connection is deliberately upload-only: it never deletes or overwrites cloud
 * records. Existing students and lessons are matched before inserts to make retries safe.
 */
export async function uploadLocalDataToCloud(
  session: MobileSignInResult,
  localStudents: LocalStudentForSync[],
  localLessons: LocalLessonForSync[],
) {
  const remoteStudents = await fetchRemoteStudents(session);
  const studentByName = new Map(remoteStudents.map(student => [normalizeName(student.fullName), student]));
  const studentIds = new Map<string, string>();
  let studentsCreated = 0;

  for (const local of localStudents) {
    const key = normalizeName(local.name);
    if (!key) continue;
    let remote = studentByName.get(key);
    if (!remote) {
      remote = await createRemoteStudent(session, {
        fullName: local.name.trim(),
        phone: phoneForApi(local.phone),
        telegram: local.telegram?.trim() || undefined,
      });
      studentByName.set(key, remote);
      studentsCreated += 1;
    }
    studentIds.set(local.id, remote.id);
  }

  const remoteLessons = await fetchRemoteLessons(session);
  const lessonKeys = new Set(remoteLessons.map(lesson =>
    [lesson.studentId, new Date(lesson.startsAt).getTime(), lesson.durationMinutes, normalizeName(lesson.lessonTypeName)].join("|"),
  ));
  let lessonsCreated = 0;
  let lessonsAlreadyPresent = 0;

  for (const local of localLessons) {
    const studentId = studentIds.get(
      localStudents.find(student => normalizeName(student.name) === normalizeName(local.student))?.id || "",
    );
    if (!studentId || !Number.isFinite(local.duration) || local.duration < 1) continue;
    const start = localDateTime(local.date, local.time);
    if (!Number.isFinite(start.getTime())) continue;
    const end = new Date(start.getTime() + local.duration * 60_000);
    const key = [studentId, start.getTime(), local.duration, normalizeName(local.type)].join("|");
    if (lessonKeys.has(key)) {
      lessonsAlreadyPresent += 1;
      continue;
    }

    const numericPrice = Number(String(local.price || "").replace(/[^0-9,.]/g, "").replace(",", "."));
    const status: RemoteLesson["status"] =
      local.status === "completed" ? "completed" :
      local.status === "cancelled" ? "cancelled" :
      local.status === "no_show" ? "no_show" : "scheduled";

    await createRemoteLesson(session, {
      studentId,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      durationMinutes: local.duration,
      lessonTypeName: local.type.trim() || "Практичне заняття",
      status,
      notes: [local.comment?.trim()].filter(Boolean).join("\\n") || undefined,
      priceAmount: Number.isFinite(numericPrice) && numericPrice >= 0 && String(local.price || "").trim() ? numericPrice : undefined,
    });
    lessonKeys.add(key);
    lessonsCreated += 1;
  }

  return {
    studentsCreated,
    studentsTotal: localStudents.length,
    lessonsCreated,
    lessonsAlreadyPresent,
    lessonsTotal: localLessons.length,
  };
}
