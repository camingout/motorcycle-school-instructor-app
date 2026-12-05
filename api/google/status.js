const {
  sendJson, methodNotAllowed, requireSession, redisGet, decryptRecord, tokenKey,
} = require("../../server/googleOAuth");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
  try {
    const session = requireSession(req, res);
    if (!session) return;
    const raw = await redisGet(tokenKey(session.sub));
    if (!raw) return sendJson(res, 200, { connected: false });
    const account = decryptRecord(raw);
    sendJson(res, 200, { connected: true, email: account.email, selected_calendar_id: account.selected_calendar_id || null, selected_calendar_summary: account.selected_calendar_summary || null });
  } catch (error) {
    sendJson(res, 500, { error: "google_status_unavailable" });
  }
};
