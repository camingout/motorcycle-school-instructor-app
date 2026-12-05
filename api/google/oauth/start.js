const {
  GOOGLE_SCOPE, STATE_COOKIE, VERIFIER_COOKIE, requiredEnv, sendJson,
  methodNotAllowed, setCookie, createOAuthState, createCodeVerifier, createCodeChallenge,
} = require("../../../../server/googleOAuth");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
  try {
    const state = createOAuthState();
    const verifier = createCodeVerifier();
    setCookie(res, STATE_COOKIE, state, 600);
    setCookie(res, VERIFIER_COOKIE, verifier, 600);

    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", requiredEnv("GOOGLE_CLIENT_ID"));
    url.searchParams.set("redirect_uri", requiredEnv("GOOGLE_REDIRECT_URI"));
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", GOOGLE_SCOPE);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", createCodeChallenge(verifier));
    url.searchParams.set("code_challenge_method", "S256");

    res.statusCode = 302;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Location", url.toString());
    res.end();
  } catch (error) {
    sendJson(res, 500, { error: "oauth_start_failed" });
  }
};
