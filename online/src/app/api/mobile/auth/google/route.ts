import { NextResponse } from "next/server";
import { bootstrapGoogleIdentity } from "@/lib/identity-bootstrap";
import { getDb } from "@/lib/db";
import { listAvailableOrganizationsForUser } from "@/lib/organization-repository";
import { issueMobileAccessToken } from "@/lib/mobile-auth";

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
    scope?: string;
  };
  let profile: {
    sub?: string;
    email?: string;
    email_verified?: boolean;
  };

  try {
    // Send the bearer credential in the request body, never in a URL that
    // could be copied into proxy, platform, or upstream access logs.
    const tokenInfoBody = new URLSearchParams({ access_token: googleAccessToken });
    const tokenResponse = await fetch("https://www.googleapis.com/oauth2/v2/tokeninfo", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenInfoBody,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!tokenResponse.ok) return error("Google access token is invalid or expired", 401);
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
  const allowedEmail = (process.env.ADMIN_EMAIL ?? process.env.GOOGLE_ALLOWED_EMAIL)
    ?.trim().toLowerCase();
  const scopes = new Set((tokenInfo.scope ?? "").split(/\s+/).filter(Boolean));
  const expiresIn = Number(tokenInfo.expires_in);

  if (
    !profile.sub ||
    !email ||
    profile.email_verified !== true ||
    !Number.isFinite(expiresIn) ||
    expiresIn <= 0 ||
    !scopes.has("openid") ||
    !(scopes.has("email") || scopes.has("https://www.googleapis.com/auth/userinfo.email"))
  ) {
    return error("Google account verification failed", 401);
  }

  if (!allowedEmail || email !== allowedEmail) {
    return error("This Google account is not authorized for Instructor Pro", 403);
  }

  let identity: Awaited<ReturnType<typeof bootstrapGoogleIdentity>>;
  try {
    identity = await bootstrapGoogleIdentity({
      subject: profile.sub,
      email,
      name: email,
    });
  } catch {
    return error("Google account is not linked to an active Instructor Pro profile", 403);
  }

  const organizations = await listAvailableOrganizationsForUser(getDb(), identity.userId);
  if (organizations.length === 0) {
    return error("Active organization membership is required", 403);
  }
  if (organizations.length !== 1) {
    return error("Mobile access currently requires exactly one active organization", 403);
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
