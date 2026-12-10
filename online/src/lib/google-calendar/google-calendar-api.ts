import "server-only";

export type GoogleWritableCalendar = {
  id: string;
  summary: string;
  primary: boolean;
  accessRole: "owner" | "writer";
};

export class GoogleCalendarProviderError extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, code: string, retryable: boolean) {
    super(message);
    this.name = "GoogleCalendarProviderError";
    this.code = code;
    this.retryable = retryable;
  }
}

type GoogleTokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
};

type GoogleCalendarListResponse = {
  items?: Array<{
    id?: string;
    summary?: string;
    primary?: boolean;
    accessRole?: string;
  }>;
  nextPageToken?: string;
  error?: { errors?: Array<{ reason?: string }> };
};

async function readProviderError(response: Response): Promise<GoogleCalendarProviderError> {
  const body = await response.json().catch(() => null) as
    | {
        error?: string | {
          status?: string;
          message?: string;
          errors?: Array<{ reason?: string }>;
        };
        error_description?: string;
        errors?: Array<{ reason?: string }>;
      }
    | null;
  const providerError = typeof body?.error === "object" ? body.error : null;
  const code = (
    typeof body?.error === "string" ? body.error : undefined
  ) ?? providerError?.errors?.[0]?.reason ?? providerError?.status ??
    body?.errors?.[0]?.reason ?? `http_${response.status}`;
  const retryable = response.status === 429 || response.status >= 500;
  return new GoogleCalendarProviderError(
    "Google Calendar provider request failed",
    code,
    retryable,
  );
}

export async function refreshGoogleAccessToken(input: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<string> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      refresh_token: input.refreshToken,
      client_id: input.clientId,
      client_secret: input.clientSecret,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const body = await response.json().catch(() => null) as GoogleTokenResponse | null;
  if (!response.ok) {
    const code = body?.error ?? `http_${response.status}`;
    throw new GoogleCalendarProviderError(
      "Google access token refresh failed",
      code,
      response.status === 429 || response.status >= 500,
    );
  }
  if (!body || typeof body.access_token !== "string" || !body.access_token) {
    throw new GoogleCalendarProviderError("Google token response is invalid", "invalid_response", false);
  }
  return body.access_token;
}

export async function listGoogleWritableCalendars(
  accessToken: string,
): Promise<GoogleWritableCalendar[]> {
  const calendars: GoogleWritableCalendar[] = [];
  let pageToken: string | undefined;

  // Bound pagination so a provider response cannot cause an unbounded server request.
  for (let page = 0; page < 10; page += 1) {
    const url = new URL("https://www.googleapis.com/calendar/v3/users/me/calendarList");
    url.searchParams.set("maxResults", "250");
    url.searchParams.set("showDeleted", "false");
    url.searchParams.set("fields", "nextPageToken,items(id,summary,primary,accessRole)");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw await readProviderError(response);

    const body = await response.json() as GoogleCalendarListResponse;
    for (const item of body.items ?? []) {
      if (
        typeof item.id === "string" &&
        item.id.length > 0 &&
        (item.accessRole === "owner" || item.accessRole === "writer")
      ) {
        calendars.push({
          id: item.id,
          summary: typeof item.summary === "string" && item.summary.trim()
            ? item.summary.trim()
            : item.id,
          primary: item.primary === true,
          accessRole: item.accessRole,
        });
      }
    }

    if (!body.nextPageToken) return calendars;
    pageToken = body.nextPageToken;
  }

  throw new GoogleCalendarProviderError("Google calendar list exceeded pagination limit", "pagination_limit", true);
}

export type GoogleCalendarLessonOwnership = {
  organizationId: string;
  lessonId: string;
  connectionId: string;
};

export type GoogleCalendarLessonEvent = {
  summary: string;
  description?: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
};

type GoogleCalendarEventResource = {
  id?: string;
  etag?: string;
  extendedProperties?: { private?: Record<string, string> };
};

function ownershipMatches(resource: GoogleCalendarEventResource, ownership: GoogleCalendarLessonOwnership) {
  const marker = resource.extendedProperties?.private;
  return marker?.instructorPro === "1" &&
    marker.organizationId === ownership.organizationId &&
    marker.lessonId === ownership.lessonId &&
    marker.connectionId === ownership.connectionId;
}

async function getGoogleEvent(input: {
  accessToken: string; calendarId: string; eventId: string;
}): Promise<{ response: Response; resource: GoogleCalendarEventResource | null }> {
  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/" +
    encodeURIComponent(input.calendarId) + "/events/" + encodeURIComponent(input.eventId));
  const response = await fetch(url, {
    headers: { Authorization: "Bearer " + input.accessToken, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404 || response.status === 410) return { response, resource: null };
  if (!response.ok) throw await readProviderError(response);
  return { response, resource: await response.json() as GoogleCalendarEventResource };
}

function eventPayload(event: GoogleCalendarLessonEvent, ownership: GoogleCalendarLessonOwnership) {
  return {
    summary: event.summary,
    description: event.description,
    start: { dateTime: event.startsAt.toISOString(), timeZone: event.timeZone },
    end: { dateTime: event.endsAt.toISOString(), timeZone: event.timeZone },
    extendedProperties: {
      private: {
        instructorPro: "1",
        organizationId: ownership.organizationId,
        lessonId: ownership.lessonId,
        connectionId: ownership.connectionId,
      },
    },
  };
}

async function mutateGoogleEvent(input: {
  accessToken: string; calendarId: string; eventId: string;
  method: "POST" | "PATCH"; payload?: Record<string, unknown>; etag?: string;
}): Promise<GoogleCalendarEventResource> {
  const base = new URL("https://www.googleapis.com/calendar/v3/calendars/" +
    encodeURIComponent(input.calendarId) + "/events");
  const url = input.method === "POST" ? base : new URL(base.toString() + "/" + encodeURIComponent(input.eventId));
  const headers: Record<string, string> = {
    Authorization: "Bearer " + input.accessToken,
    Accept: "application/json",
  };
  if (input.payload) headers["Content-Type"] = "application/json";
  if (input.etag) headers["If-Match"] = input.etag;
  const response = await fetch(url, {
    method: input.method,
    headers,
    ...(input.payload ? { body: JSON.stringify(input.payload) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw await readProviderError(response);
  if (response.status === 204) return { id: input.eventId };
  return await response.json() as GoogleCalendarEventResource;
}

/** Creates or updates only the event carrying the exact private lesson/tenant/connection marker. */
export async function upsertGoogleCalendarLessonEvent(input: {
  accessToken: string;
  calendarId: string;
  eventId?: string | null;
  idempotencyKey: string;
  ownership: GoogleCalendarLessonOwnership;
  event: GoogleCalendarLessonEvent;
}): Promise<string> {
  if (!input.idempotencyKey || !/^[a-v0-9]{5,1024}$/.test(input.idempotencyKey)) {
    throw new GoogleCalendarProviderError("A valid stable Google event ID is required", "missing_idempotency_key", false);
  }
  const payload = eventPayload(input.event, input.ownership);
  const candidateId = input.eventId || input.idempotencyKey;

  if (input.eventId) {
    const existing = await getGoogleEvent({ accessToken: input.accessToken, calendarId: input.calendarId, eventId: input.eventId });
    if (existing.resource) {
      if (!ownershipMatches(existing.resource, input.ownership)) {
        throw new GoogleCalendarProviderError("Google event ownership marker does not match", "event_marker_mismatch", false);
      }
      const updated = await mutateGoogleEvent({
        accessToken: input.accessToken, calendarId: input.calendarId, eventId: input.eventId,
        method: "PATCH", payload, etag: existing.resource.etag,
      });
      if (typeof updated.id !== "string" || !updated.id) throw new GoogleCalendarProviderError("Google event response is invalid", "invalid_response", true);
      return updated.id;
    }
  }

  const created = await mutateGoogleEvent({
    accessToken: input.accessToken, calendarId: input.calendarId, eventId: candidateId,
    method: "POST", payload: { id: input.idempotencyKey, ...payload },
  }).catch(async (cause: unknown) => {
    if (!(cause instanceof GoogleCalendarProviderError) || cause.code !== "http_409") throw cause;
    const existing = await getGoogleEvent({ accessToken: input.accessToken, calendarId: input.calendarId, eventId: input.idempotencyKey });
    if (!existing.resource) throw cause;
    if (!ownershipMatches(existing.resource, input.ownership)) {
      throw new GoogleCalendarProviderError("Google event ownership marker does not match", "event_marker_mismatch", false);
    }
    return mutateGoogleEvent({
      accessToken: input.accessToken, calendarId: input.calendarId, eventId: input.idempotencyKey,
      method: "PATCH", payload, etag: existing.resource.etag,
    });
  });
  if (typeof created.id !== "string" || !created.id) throw new GoogleCalendarProviderError("Google event response is invalid", "invalid_response", true);
  return created.id;
}

/** Deletes only an event whose private ownership marker matches this local lesson and connection. */
export async function deleteGoogleCalendarLessonEvent(input: {
  accessToken: string;
  calendarId: string;
  eventId: string;
  ownership: GoogleCalendarLessonOwnership;
}): Promise<void> {
  const existing = await getGoogleEvent(input);
  if (!existing.resource) return;
  if (!ownershipMatches(existing.resource, input.ownership)) {
    throw new GoogleCalendarProviderError("Google event ownership marker does not match", "event_marker_mismatch", false);
  }
  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/" +
    encodeURIComponent(input.calendarId) + "/events/" + encodeURIComponent(input.eventId));
  const response = await fetch(url, {
    method: "DELETE",
    headers: {
      Authorization: "Bearer " + input.accessToken,
      Accept: "application/json",
      ...(existing.resource.etag ? { "If-Match": existing.resource.etag } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404 || response.status === 410 || response.status === 204) return;
  if (!response.ok) throw await readProviderError(response);
}
