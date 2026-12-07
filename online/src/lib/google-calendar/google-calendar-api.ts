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

export type GoogleCalendarLessonEvent = {
  summary: string;
  description?: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
};

async function readEventResponse(response: Response): Promise<{ id?: string }> {
  if (!response.ok) throw await readProviderError(response);
  if (response.status === 204) return {};
  return await response.json() as { id?: string };
}

/** Creates or updates one event in the explicitly selected writable calendar. */
export async function upsertGoogleCalendarLessonEvent(input: {
  accessToken: string;
  calendarId: string;
  eventId?: string | null;
  /** Stable Google event ID derived from the local sync row; required for safe create retries. */
  idempotencyKey?: string;
  event: GoogleCalendarLessonEvent;
}): Promise<string> {
  const base = new URL("https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(input.calendarId) + "/events");
  const body = {
    summary: input.event.summary,
    description: input.event.description,
    start: { dateTime: input.event.startsAt.toISOString(), timeZone: input.event.timeZone },
    end: { dateTime: input.event.endsAt.toISOString(), timeZone: input.event.timeZone },
  };
  const updateUrl = (eventId: string) => new URL(base.toString() + "/" + encodeURIComponent(eventId));
  const request = (url: URL, method: "POST" | "PATCH", payload: Record<string, unknown>) =>
    fetch(url, {
      method,
      headers: { Authorization: "Bearer " + input.accessToken, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

  if (input.eventId) {
    const response = await request(updateUrl(input.eventId), "PATCH", body);
    const result = await readEventResponse(response);
    if (typeof result.id !== "string" || !result.id) throw new GoogleCalendarProviderError("Google event response is invalid", "invalid_response", true);
    return result.id;
  }

  if (!input.idempotencyKey || !/^[a-v0-9]{5,1024}$/.test(input.idempotencyKey)) {
    throw new GoogleCalendarProviderError("A valid stable Google event ID is required for event creation", "missing_idempotency_key", false);
  }
  const response = await request(base, "POST", { id: input.idempotencyKey, ...body });
  if (response.status === 409) {
    // A prior POST may have succeeded while its response was lost. Update the same deterministic ID.
    const recovered = await request(updateUrl(input.idempotencyKey), "PATCH", body);
    const result = await readEventResponse(recovered);
    if (typeof result.id !== "string" || !result.id) throw new GoogleCalendarProviderError("Google event recovery response is invalid", "invalid_response", true);
    return result.id;
  }
  const result = await readEventResponse(response);
  if (typeof result.id !== "string" || !result.id) throw new GoogleCalendarProviderError("Google event response is invalid", "invalid_response", true);
  return result.id;
}

/** Deletes a previously synchronized event; an already-missing event is success. */
export async function deleteGoogleCalendarLessonEvent(input: { accessToken: string; calendarId: string; eventId: string }): Promise<void> {
  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(input.calendarId) + "/events/" + encodeURIComponent(input.eventId));
  const response = await fetch(url, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + input.accessToken, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404 || response.status === 410 || response.status === 204) return;
  if (!response.ok) throw await readProviderError(response);
}
