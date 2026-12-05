const {
  sendJson, methodNotAllowed, requireSession, redisGet, decryptRecord,
  tokenKey, googleAccessToken,
} = require("../../server/googleOAuth");

const GOOGLE_API = "https://www.googleapis.com/calendar/v3";

function validDateTime(value) {
  if (typeof value !== "string" || value.length > 64) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
}

function buildEvent(input, lessonId) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const summary = typeof input.summary === "string" ? input.summary.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const start = input.start;
  const end = input.end;
  if (!summary || summary.length > 200 || description.length > 2000) return null;
  if (!start || !end || !validDateTime(start.dateTime) || !validDateTime(end.dateTime)) return null;
  if (typeof start.timeZone !== "string" || start.timeZone.length > 80 || typeof end.timeZone !== "string" || end.timeZone.length > 80) return null;
  if (new Date(end.dateTime).getTime() <= new Date(start.dateTime).getTime()) return null;
  return {
    summary,
    ...(description ? { description } : {}),
    start: { dateTime: start.dateTime, timeZone: start.timeZone },
    end: { dateTime: end.dateTime, timeZone: end.timeZone },
    extendedProperties: { private: { motoInstructorLessonId: lessonId } },
  };
}

async function googleRequest(accessToken, calendarId, eventId, method, body) {
  const url = new URL(`${GOOGLE_API}/calendars/${encodeURIComponent(calendarId)}/events${eventId ? `/${encodeURIComponent(eventId)}` : ""}`);
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("Google Calendar event request failed");
    error.httpStatus = response.status;
    error.googleStatus = response.status;
    throw error;
  }
  return data;
}

async function findExistingEvent(accessToken, calendarId, lessonId) {
  const url = new URL(`${GOOGLE_API}/calendars/${encodeURIComponent(calendarId)}/events`);
  url.searchParams.set("privateExtendedProperty", `motoInstructorLessonId=${lessonId}`);
  url.searchParams.set("maxResults", "2");
  url.searchParams.set("showDeleted", "false");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error("Google Calendar event lookup failed");
    error.httpStatus = response.status;
    error.googleStatus = response.status;
    throw error;
  }
  return Array.isArray(data.items) ? data.items[0] : null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
  try {
    const session = requireSession(req, res);
    if (!session) return;

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const operation = body.operation;
    const lessonId = typeof body.lesson_id === "string" ? body.lesson_id.trim() : "";
    if (!lessonId || lessonId.length > 128 || !/^[A-Za-z0-9_-]+$/.test(lessonId)) {
      return sendJson(res, 400, { error: "invalid_lesson_id" });
    }
    if (operation !== "upsert" && operation !== "delete") {
      return sendJson(res, 400, { error: "invalid_operation" });
    }

    const raw = await redisGet(tokenKey(session.sub));
    if (!raw) return sendJson(res, 401, { error: "google_not_connected" });
    const account = decryptRecord(raw);
    const calendarId = account.selected_calendar_id;
    if (typeof calendarId !== "string" || !calendarId) {
      return sendJson(res, 409, { error: "google_calendar_not_selected" });
    }
    const accessToken = await googleAccessToken(account);

    if (operation === "delete") {
      let eventId = typeof body.event_id === "string" ? body.event_id.trim() : "";
      if (eventId.length > 1024) return sendJson(res, 400, { error: "invalid_event_id" });
      if (!eventId) {
        const existing = await findExistingEvent(accessToken, calendarId, lessonId);
        eventId = existing && typeof existing.id === "string" ? existing.id : "";
      }
      if (eventId) {
        try {
          const existing = await googleRequest(accessToken, calendarId, eventId, "GET");
          const ownerLessonId = existing && existing.extendedProperties && existing.extendedProperties.private
            ? existing.extendedProperties.private.motoInstructorLessonId
            : "";
          if (ownerLessonId !== lessonId) return sendJson(res, 403, { error: "event_lesson_mismatch" });
          await googleRequest(accessToken, calendarId, eventId, "DELETE");
        } catch (error) {
          if (error.httpStatus !== 404) throw error;
        }
      }
      return sendJson(res, 200, { synced: true, deleted: true, calendar_id: calendarId });
    }

    const event = buildEvent(body.event, lessonId);
    if (!event) return sendJson(res, 400, { error: "invalid_event" });
    let eventId = typeof body.event_id === "string" && body.event_id.trim()
      ? body.event_id.trim()
      : "";
    if (eventId.length > 1024) return sendJson(res, 400, { error: "invalid_event_id" });

    let saved;
    if (eventId) {
      try {
        const existing = await googleRequest(accessToken, calendarId, eventId, "GET");
        const ownerLessonId = existing && existing.extendedProperties && existing.extendedProperties.private
          ? existing.extendedProperties.private.motoInstructorLessonId
          : "";
        if (ownerLessonId !== lessonId) return sendJson(res, 403, { error: "event_lesson_mismatch" });
        saved = await googleRequest(accessToken, calendarId, eventId, "PATCH", event);
      } catch (error) {
        if (error.httpStatus !== 404) throw error;
        eventId = "";
      }
    }
    if (!eventId) {
      const existing = await findExistingEvent(accessToken, calendarId, lessonId);
      if (existing && typeof existing.id === "string") {
        eventId = existing.id;
        saved = await googleRequest(accessToken, calendarId, eventId, "PATCH", event);
      } else {
        saved = await googleRequest(accessToken, calendarId, "", "POST", event);
        eventId = saved.id;
      }
    }
    if (!eventId) throw new Error("Google Calendar did not return an event ID");
    return sendJson(res, 200, { synced: true, event_id: eventId, calendar_id: calendarId });
  } catch (error) {
    console.error("[google-calendar] event sync failed", {
      errorName: error && typeof error.name === "string" ? error.name.slice(0, 80) : "Error",
      ...(Number.isInteger(error && error.httpStatus) ? { httpStatus: error.httpStatus } : {}),
    });
    return sendJson(res, error && error.reauthorizationRequired ? 401 : 502, {
      error: error && error.reauthorizationRequired
        ? "google_reauthorization_required"
        : "google_calendar_event_sync_failed",
    });
  }
};
