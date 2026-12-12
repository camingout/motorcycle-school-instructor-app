import { NextResponse } from "next/server";
import { bootstrapGoogleIdentity, IdentityBootstrapError } from "@/lib/identity-bootstrap";
import { getDb } from "@/lib/db";
import { listAvailableOrganizationsForUser } from "@/lib/organization-repository";
import { issueMobileAccessToken } from "@/lib/mobile-auth";
import {
  createGoogleTokenInfoRequest,
  describeGoogleTokenRejection,
  getGoogleTokenRemainingSeconds,
  hasInstructorMobileOrganization,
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
    // Google tokeninfo requires the token as a query parameter. Keep this
    // URL ephemeral and never log it or include it in error messages.
    const tokenInfoRequest = createGoogleTokenInfoRequest(googleAccessToken);
    const tokenResponse = await fetch(tokenInfoRequest.url, tokenInfoRequest.init);
    if (!tokenResponse.ok) {
      const rejection = await tokenResponse.json().catch(() => ({}));
      const diagnostic = describeGoogleTokenRejection(tokenResponse.status, rejection);
      // Never log the token, token-info URL, or the full upstream response.
      console.warn("Mobile Google access token rejected", {
        status: tokenResponse.status,
        errorCode: diagnostic.errorCode,
        errorDescription: diagnostic.errorDescription,
        tokenLength: googleAccessToken.length,
      });
      return error(diagnostic.message, 401);
    }
    tokenInfo = await tokenResponse.json();

    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      method: "GET",
      headers: { Authorization: `Bearer ${googleAccessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!profileResponse.ok) return error("Google identity verification failed", 401);
    profile = await profileResponse.json();
  } catch {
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
    return error("Google account verification failed", 401);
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
  if (organizations.length === 0) {
    return error("Active organization membership is required", 403);
  }
  if (!hasInstructorMobileOrganization(organizations)) {
    return error("At least one active instructor profile is required for mobile access", 403);
  }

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
    organizations,
  }, { headers });
}
