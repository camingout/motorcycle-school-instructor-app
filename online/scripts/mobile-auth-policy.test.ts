import assert from "node:assert/strict";
import test from "node:test";
import {
  createGoogleTokenInfoRequest,
  hasSingleActiveMobileOrganization,
  isAllowedGoogleTokenAudience,
  parseAllowedGoogleClientIds,
} from "../src/lib/mobile-auth-policy.ts";

test("Google token introspection sends the access token in a POST body, not the URL", () => {
  const accessToken = "sensitive-google-access-token";
  const request = createGoogleTokenInfoRequest(accessToken);

  assert.equal(request.init.method, "POST");
  assert.equal(request.url.includes(accessToken), false);
  assert.equal(new URL(request.url).search, "");
  assert.equal(
    new URLSearchParams(String(request.init.body)).get("access_token"),
    accessToken,
  );
  assert.equal(
    (request.init.headers as Record<string, string>)["Content-Type"],
    "application/x-www-form-urlencoded",
  );
});

test("mobile access is allowed only when exactly one active organization exists", () => {
  assert.equal(hasSingleActiveMobileOrganization([]), false);
  assert.equal(hasSingleActiveMobileOrganization([{ organizationId: "org-1" }]), true);
  assert.equal(
    hasSingleActiveMobileOrganization([
      { organizationId: "org-1" },
      { organizationId: "org-2" },
    ]),
    false,
  );
});

test("Google token audience check is skipped when no Android client IDs are configured", () => {
  assert.equal(parseAllowedGoogleClientIds(undefined).length, 0);
  assert.equal(parseAllowedGoogleClientIds(" , ").length, 0);
  assert.equal(isAllowedGoogleTokenAudience({ issued_to: "any-client" }, []), true);
});

test("Google token audience check enforces configured client IDs", () => {
  const allowed = parseAllowedGoogleClientIds("client-a.apps.googleusercontent.com, client-b.apps.googleusercontent.com");
  assert.equal(allowed.length, 2);
  assert.equal(isAllowedGoogleTokenAudience({ issued_to: "client-a.apps.googleusercontent.com" }, allowed), true);
  assert.equal(isAllowedGoogleTokenAudience({ audience: "client-b.apps.googleusercontent.com" }, allowed), true);
  assert.equal(isAllowedGoogleTokenAudience({ issued_to: "other.apps.googleusercontent.com" }, allowed), false);
  assert.equal(isAllowedGoogleTokenAudience({}, allowed), false);
});
