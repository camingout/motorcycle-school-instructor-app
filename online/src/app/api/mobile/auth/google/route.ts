import { NextResponse } from "next/server";
import { bootstrapGoogleIdentity, IdentityBootstrapError } from "@/lib/identity-bootstrap";
import { getDb } from "@/lib/db";
import { listAvailableOrganizationsForUser } from "@/lib/organization-repository";
import { issueMobileAccessToken } from "@/lib/mobile-auth";
import {
  createGoogleTokenInfoRequest,
  getGoogleTokenInfoErrorCode,
  getGoogleTokenRemainingSeconds,
  isGoogleUpstreamTemporaryFailure,
  isAllowedGoogleTokenAudience,
  parseAllowedGoogleClientIds,
} from "@/lib/mobile-auth-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Invalid JSON body", 400);
  }

  const googleAccessToken =
    body && typeof body === "object" && "googleAccessToken" in body &&
    typeof body.googleAccessToken === "string"
      ? body.googleAccessToken.trim()
      : "";

  if (!googleAccessToken || googleAccessToken.length > 8192) {
    return error("Google access token is required", 400);
  }

  let tokenInfo: {
    expires_in?: string | number;
    exp?: string | number;
    scope?: string;
    issued_to?: string;
    audience?: string;
  };
  let profile: {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string | null;
    picture?: string | null;
  };

  try {
    // Never log the token or the token-introspection URL: both contain a credential.
    const tokenInfoRequest = createGoogleTokenInfoRequest(googleAccessToken);
    const tokenResponse = await fetch(tokenInfoRequest.url, tokenInfoRequest.init);
    if (!tokenResponse.ok) {
      const failurePayload: unknown = await tokenResponse.json().catch(() => null);
      const upstreamError = getGoogleTokenInfoErrorCode(failurePayload);
      console.error("Mobile Google token introspection rejected", {
        upstreamStatus: tokenResponse.status,
        upstreamError,
      });
      if (isGoogleUpstreamTemporaryFailure(tokenResponse.status)) {
        return error("Google token verification is temporarily unavailable", 503);
      }
      return error(
        `Google rejected the access token (HTTP ${tokenResponse.status}, ${upstreamError})`,
        401,
      );
    }
    tokenInfo = await tokenResponse.json();

    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      method: "GET",
      headers: { Authorization: `Bearer ${googleAccessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!profileResponse.ok) {
      console.error("Mobile Google userinfo verification rejected", {
        upstreamStatus: profileResponse.status,
      });
      if (isGoogleUpstreamTemporaryFailure(profileResponse.status)) {
        return error("Google identity verification is temporarily unavailable", 503);
      }
      return error("Google identity verification failed", 401);
    }
    profile = await profileResponse.json();
  } catch (cause) {
    console.error("Mobile Google identity verification request failed", {
      error: cause instanceof Error ? cause.name : "unknown",
    });
    return error("Google identity verification is temporarily unavailable", 503);
  }

  const email = profile.email?.trim().toLowerCase();
  const scopes = new Set((tokenInfo.scope ?? "").split(/\s+/).filter(Boolean));
  const expiresIn = getGoogleTokenRemainingSeconds(tokenInfo);
  const allowedClientIds = parseAllowedGoogleClientIds(process.env.GOOGLE_ANDROID_CLIENT_ID);

  if (
    !profile.sub ||
    !email ||
    profile.email_verified !== true ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0 ||
    !scopes.has("openid") ||
    !(scopes.has("email") || scopes.has("https://www.googleapis.com/auth/userinfo.email")) ||
    !isAllowedGoogleTokenAudience(tokenInfo, allowedClientIds)
  ) {
    const failedChecks = [
      !profile.sub ? "missing_subject" : null,
      !email ? "missing_email" : null,
      profile.email_verified !== true ? "email_not_verified" : null,
      !Number.isFinite(expiresIn) ? "missing_expiry" : expiresIn <= 0 ? "expired" : null,
      !scopes.has("openid") ? "missing_openid_scope" : null,
      !(scopes.has("email") || scopes.has("https://www.googleapis.com/auth/userinfo.email"))
        ? "missing_email_scope"
        : null,
      !isAllowedGoogleTokenAudience(tokenInfo, allowedClientIds) ? "audience_mismatch" : null,
    ].filter((item): item is string => Boolean(item));
    console.error("Mobile Google account verification failed", { failedChecks });
    return error(`Google account verification failed (${failedChecks.join(", ") || "unknown"})`, 401);
  }

  let identity: Awaited<ReturnType<typeof bootstrapGoogleIdentity>>;
  try {
    identity = await bootstrapGoogleIdentity({
      subject: profile.sub,
      email,
      name: profile.name?.trim() || email,
      image: profile.picture?.trim() || null,
    });
  } catch (cause) {
    if (cause instanceof IdentityBootstrapError) {
      return error(cause.message, 403);
    }
    console.error("Mobile Google identity bootstrap failed", cause);
    return error("Instructor Pro account service is temporarily unavailable", 503);
  }

  let organizations;
  try {
    organizations = await listAvailableOrganizationsForUser(getDb(), identity.userId);
  } catch (cause) {
    console.error("Failed to load mobile user organizations", cause);
    return error("Instructor Pro account service is temporarily unavailable", 503);
  }
  // A verified Google identity may use Android in local-only mode without a
  // connected school. Only school organizations are advertised as cloud contexts.
  const mobileOrganizations = organizations.filter(
    (organization) => organization.organizationType === "school" && organization.instructorId,
  );

  let access;
  try {
    access = issueMobileAccessToken({ userId: identity.userId, email });
  } catch {
    return error("Mobile authentication is not configured", 503);
  }

  return NextResponse.json({
    accessToken: access.token,
    tokenType: "Bearer",
    expiresAt: access.expiresAt,
    user: { id: identity.userId, email },
    organizations: mobileOrganizations,
  }, { headers });
}
