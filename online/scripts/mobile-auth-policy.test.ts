import assert from "node:assert/strict";
import test from "node:test";
import {
  createGoogleTokenInfoRequest,
  hasSingleActiveMobileOrganization,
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
