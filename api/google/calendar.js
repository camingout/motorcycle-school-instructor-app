const {
  sendJson, methodNotAllowed, requireSession, redisGet, redisSet,
  decryptRecord, encryptRecord, tokenKey, googleAccessToken, googleCalendarList,
} = require("../../server/googleOAuth");

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "PUT") return methodNotAllowed(res, ["GET", "PUT"]);
  try {
    const session = requireSession(req, res);
    if (!session) return;
    const key = tokenKey(session.sub);
    const raw = await redisGet(key);
    if (!raw) return sendJson(res, 401, { error: "google_not_connected" });
    const account = decryptRecord(raw);

    if (req.method === "GET") {
      return sendJson(res, 200, {
        calendar_id: account.selected_calendar_id || null,
        calendar_summary: account.selected_calendar_summary || null,
      });
    }

    const calendarId = req.body && typeof req.body.calendar_id === "string"
      ? req.body.calendar_id.trim()
      : "";
    if (!calendarId || calendarId.length > 1024) {
      return sendJson(res, 400, { error: "invalid_calendar_id" });
    }
    const accessToken = await googleAccessToken(account);
    const calendars = await googleCalendarList(accessToken);
    const selected = calendars.find(item => item.id === calendarId);
    if (!selected) return sendJson(res, 404, { error: "calendar_not_found_or_not_accessible" });
    if (selected.accessRole !== "owner" && selected.accessRole !== "writer") {
      return sendJson(res, 403, { error: "calendar_is_read_only" });
    }

    account.selected_calendar_id = selected.id;
    account.selected_calendar_summary = selected.summary;
    account.updated_at = new Date().toISOString();
    await redisSet(key, encryptRecord(account));
    return sendJson(res, 200, {
      calendar_id: selected.id,
      calendar_summary: selected.summary,
    });
  } catch (error) {
    console.error("[google-calendar] selection failed", {
      errorName: error && typeof error.name === "string" ? error.name.slice(0, 80) : "Error",
      ...(Number.isInteger(error && error.httpStatus) ? { httpStatus: error.httpStatus } : {}),
      ...(typeof (error && error.googleError) === "string" ? { googleError: error.googleError } : {}),
    });
    return sendJson(res, error && error.httpStatus === 401 ? 401 : 502, {
      error: error && error.name === "GoogleTokenRefreshError"
        ? "google_reauthorization_required"
        : "google_calendar_selection_failed",
    });
  }
};
