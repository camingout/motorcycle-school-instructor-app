const {
  sendJson, methodNotAllowed, requireSession, redisGet, decryptRecord,
  tokenKey, googleAccessToken, googleCalendarList,
} = require("../../server/googleOAuth");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
  try {
    const session = requireSession(req, res);
    if (!session) return;
    const raw = await redisGet(tokenKey(session.sub));
    if (!raw) return sendJson(res, 401, { error: "google_not_connected" });
    const account = decryptRecord(raw);
    const accessToken = await googleAccessToken(account);
    const calendars = await googleCalendarList(accessToken);
    sendJson(res, 200, {
      calendars: calendars.map(({ id, summary, primary, accessRole, timeZone }) => ({
        id, summary, primary, accessRole, writable: accessRole === "owner" || accessRole === "writer",
        ...(timeZone ? { timeZone } : {}),
      })),
      selected_calendar_id: account.selected_calendar_id || null,
      selected_calendar_summary: account.selected_calendar_summary || null,
    });
  } catch (error) {
    console.error("[google-calendar] list failed", {
      errorName: error && typeof error.name === "string" ? error.name.slice(0, 80) : "Error",
      ...(Number.isInteger(error && error.httpStatus) ? { httpStatus: error.httpStatus } : {}),
      ...(typeof (error && error.googleError) === "string" ? { googleError: error.googleError } : {}),
    });
    sendJson(res, error && error.httpStatus === 401 ? 401 : 502, {
      error: error && error.name === "GoogleTokenRefreshError"
        ? "google_reauthorization_required"
        : "google_calendars_unavailable",
    });
  }
};
