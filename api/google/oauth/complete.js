const {
  sendJson, methodNotAllowed, requiredEnv, redisGetDel, signSession,
} = require("../../../../server/googleOAuth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
  try {
    const ticket = req.body && typeof req.body.ticket === "string" ? req.body.ticket : "";
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(ticket)) return sendJson(res, 400, { error: "invalid_ticket" });
    const raw = await redisGetDel(`moto-instructor:google-ticket:${ticket}`);
    if (!raw) return sendJson(res, 401, { error: "ticket_expired_or_used" });
    const account = JSON.parse(raw);
    const sessionToken = signSession(account);
    sendJson(res, 200, {
      session_token: sessionToken,
      token_type: "Bearer",
      expires_in: 2592000,
      email: account.email,
    });
  } catch (error) {
    sendJson(res, 500, { error: "session_exchange_failed" });
  }
};
