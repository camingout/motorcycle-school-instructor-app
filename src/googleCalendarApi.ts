export type GoogleCalendarItem = {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole?: string;
  timeZone?: string;
};

export type GoogleCalendarEvent = {
  summary: string;
  description?: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
};

type GoogleApiError = { error?: { message?: string; code?: number } };

const API_ROOT = 'https://www.googleapis.com/calendar/v3';

async function googleRequest<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_ROOT}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({} as GoogleApiError));
    const message = body?.error?.message || `Google Calendar API error (${response.status})`;
    const error = new Error(message) as Error & { status?: number; googleCode?: number };
    error.status = response.status;
    error.googleCode = body?.error?.code;
    throw error;
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function listWritableGoogleCalendars(accessToken: string): Promise<GoogleCalendarItem[]> {
  const calendars: GoogleCalendarItem[] = [];
  let pageToken = '';

  do {
    const params = new URLSearchParams({
      maxResults: '250',
      showDeleted: 'false',
      fields: 'nextPageToken,items(id,summary,primary,accessRole,timeZone)',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const result = await googleRequest<{
      items?: GoogleCalendarItem[];
      nextPageToken?: string;
    }>(accessToken, `/users/me/calendarList?${params.toString()}`);

    calendars.push(...(result.items || []).filter(item =>
      item && typeof item.id === 'string' &&
      typeof item.summary === 'string' &&
      ['owner', 'writer'].includes(item.accessRole || '')
    ));
    pageToken = result.nextPageToken || '';
  } while (pageToken);

  return calendars;
}

// Google permits client-supplied event IDs using lowercase base32hex characters.
// A deterministic ID makes a retried insert idempotent even if the first response was lost.
export function stableGoogleEventId(lessonId: string): string {
  const alphabet = '0123456789abcdefghijklmnopqrstuv';
  const hash = (seed: number) => {
    let value = seed >>> 0;
    for (let index = 0; index < lessonId.length; index += 1) {
      value ^= lessonId.charCodeAt(index);
      value = Math.imul(value, 16777619) >>> 0;
    }
    return value >>> 0;
  };
  const encode = (value: number) => {
    let result = '';
    for (let index = 0; index < 7; index += 1) {
      result = alphabet[value & 31] + result;
      value >>>= 5;
    }
    return result;
  };
  return `a${encode(hash(2166136261))}${encode(hash(2246822519))}`;
}

export async function upsertGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  lessonId: string,
  event: GoogleCalendarEvent,
  knownEventId?: string
): Promise<string> {
  const eventId = knownEventId || stableGoogleEventId(lessonId);
  const collectionPath = `/calendars/${encodeURIComponent(calendarId)}/events`;
  const eventPath = `${collectionPath}/${encodeURIComponent(eventId)}`;
  const body = {
    ...event,
    id: eventId,
    extendedProperties: {
      private: { instructorProLessonId: lessonId },
    },
  };

  if (knownEventId) {
    try {
      const existing = await googleRequest<{
        id: string;
        extendedProperties?: { private?: { instructorProLessonId?: string } };
      }>(accessToken, eventPath);
      if (existing.extendedProperties?.private?.instructorProLessonId !== lessonId) {
        throw new Error('Google Calendar event ownership mismatch; refusing to update it.');
      }
      const updated = await googleRequest<{ id: string }>(accessToken, eventPath, {
        method: 'PUT', body: JSON.stringify(body),
      });
      if (!updated?.id) throw new Error('Google Calendar did not return an event ID');
      return updated.id;
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status !== 404 && status !== 410) throw error;
      const recreated = await googleRequest<{ id: string }>(accessToken, collectionPath, {
        method: 'POST', body: JSON.stringify(body),
      });
      if (!recreated?.id) throw new Error('Google Calendar did not return an event ID');
      return recreated.id;
    }
  }

  try {
    const result = await googleRequest<{ id: string }>(
      accessToken, collectionPath, { method: 'POST', body: JSON.stringify(body) }
    );
    if (!result?.id) throw new Error('Google Calendar did not return an event ID');
    return result.id;
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 409) {
      const existing = await googleRequest<{
        id: string;
        extendedProperties?: { private?: { instructorProLessonId?: string } };
      }>(accessToken, eventPath);
      if (existing.extendedProperties?.private?.instructorProLessonId === lessonId) {
        return existing.id;
      }
    }
    throw error;
  }
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  try {
    await googleRequest<void>(
      accessToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE' }
    );
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status !== 404 && status !== 410) throw error;
  }
}


export type RemoteGoogleCalendarOwnership = {
  remoteKey: string;
  organizationId: string;
  lessonId: string;
};

function remoteOwnershipMatches(
  resource: { extendedProperties?: { private?: Record<string, string> } },
  ownership: RemoteGoogleCalendarOwnership,
) {
  const marker = resource.extendedProperties?.private;
  return marker?.instructorProRemoteKey === ownership.remoteKey &&
    marker.organizationId === ownership.organizationId &&
    marker.lessonId === ownership.lessonId;
}

/** Idempotently creates or updates only the event owned by this remote lesson. */
export async function upsertRemoteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  ownership: RemoteGoogleCalendarOwnership,
  event: GoogleCalendarEvent,
  knownEventId?: string,
): Promise<string> {
  const eventId = knownEventId || stableGoogleEventId(ownership.remoteKey);
  const collectionPath = `/calendars/${encodeURIComponent(calendarId)}/events`;
  const eventPath = `${collectionPath}/${encodeURIComponent(eventId)}`;
  const body = {
    ...event,
    id: eventId,
    extendedProperties: {
      private: {
        instructorProRemoteKey: ownership.remoteKey,
        organizationId: ownership.organizationId,
        lessonId: ownership.lessonId,
      },
    },
  };

  if (knownEventId) {
    try {
      const existing = await googleRequest<{
        id: string;
        extendedProperties?: { private?: Record<string, string> };
      }>(accessToken, eventPath);
      if (!remoteOwnershipMatches(existing, ownership)) {
        throw new Error('Google Calendar event ownership mismatch; refusing to update it.');
      }
      const updated = await googleRequest<{ id: string }>(accessToken, eventPath, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      return updated.id;
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status !== 404 && status !== 410) throw error;
      const recreated = await googleRequest<{ id: string }>(accessToken, collectionPath, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!recreated?.id) throw new Error('Google Calendar did not return an event ID');
      return recreated.id;
    }
  }

  try {
    const created = await googleRequest<{ id: string }>(accessToken, collectionPath, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (!created?.id) throw new Error('Google Calendar did not return an event ID');
    return created.id;
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status !== 409) throw error;
    const existing = await googleRequest<{
      id: string;
      extendedProperties?: { private?: Record<string, string> };
    }>(accessToken, eventPath);
    if (!remoteOwnershipMatches(existing, ownership)) {
      throw new Error('Google Calendar event ID collision; refusing to adopt an unowned event.');
    }
    return existing.id;
  }
}

/** Deletes only an event whose private ownership markers match the remote lesson. */
export async function deleteRemoteGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  ownership: RemoteGoogleCalendarOwnership,
): Promise<void> {
  const eventPath = `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
  let existing: { id: string; extendedProperties?: { private?: Record<string, string> } };
  try {
    existing = await googleRequest<{ id: string; extendedProperties?: { private?: Record<string, string> } }>(accessToken, eventPath);
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 404 || status === 410) return;
    throw error;
  }
  if (!remoteOwnershipMatches(existing, ownership)) {
    throw new Error('Google Calendar event ownership mismatch; refusing to delete it.');
  }
  await deleteGoogleCalendarEvent(accessToken, calendarId, eventId);
}


export async function deleteOwnedGoogleCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  lessonId: string,
): Promise<void> {
  const path = `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
  let existing: { id: string; extendedProperties?: { private?: { instructorProLessonId?: string } } };
  try {
    existing = await googleRequest<{ id: string; extendedProperties?: { private?: { instructorProLessonId?: string } } }>(accessToken, path);
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 404 || status === 410) return;
    throw error;
  }
  if (existing.extendedProperties?.private?.instructorProLessonId !== lessonId) {
    throw new Error('Google Calendar event ownership mismatch; refusing to delete it.');
  }
  await deleteGoogleCalendarEvent(accessToken, calendarId, eventId);
}

export async function getGoogleAccountEmail(accessToken: string): Promise<string> {
  const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Google profile request failed (HTTP ${response.status})`);
  }
  const profile = await response.json() as { email?: string; email_verified?: boolean };
  return typeof profile.email === 'string' && profile.email_verified !== false ? profile.email : '';
}
