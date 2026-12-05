const {
  sendJson, methodNotAllowed, requireSession, redisGet, redisDel, decryptRecord, tokenKey,
} = require("../../server/googleOAuth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
  try {
    const session = requireSession(req, res);
    if (!session) return;
    const key = tokenKey(session.sub);
    const raw = await redisGet(key);
    if (raw) {
      const account = decryptRecord(raw);
      const body = new URLSearchParams({ token: account.refresh_token });
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      await redisDel(key);
    }
    sendJson(res, 200, { connected: false });
  } catch (error) {
    sendJson(res, 500, { error: "google_disconnect_failed" });
  }
};
