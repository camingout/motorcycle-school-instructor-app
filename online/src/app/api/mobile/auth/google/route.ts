import { NextResponse } from "next/server";
import { bootstrapGoogleIdentity } from "@/lib/identity-bootstrap";
import { getDb } from "@/lib/db";
import { listAvailableOrganizationsForUser } from "@/lib/organization-repository";
import { issueMobileAccessToken } from "@/lib/mobile-auth";
import { hasSingleActiveMobileOrganization, isVerifiedGoogleProfile } from "@/lib/mobile-auth-policy";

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

  // Validate the access token by calling Google's OpenID Connect userinfo
  // endpoint. This avoids putting bearer credentials in URLs and avoids
  // relying on tokeninfo's ID-token-oriented POST contract.
  let profile: {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  try {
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

  if (!isVerifiedGoogleProfile(profile)) {
    return error("Google account verification failed", 401);
  }

  const email = profile.email!.trim().toLowerCase();
  const name = profile.name?.trim() || email;
  const image = profile.picture?.trim() || null;

  let identity: Awaited<ReturnType<typeof bootstrapGoogleIdentity>>;
  try {
    identity = await bootstrapGoogleIdentity({
      subject: profile.sub!,
      email,
      name,
      image,
    });
  } catch {
    return error("Google account is not linked to an active Instructor Pro profile", 403);
  }

  const organizations = await listAvailableOrganizationsForUser(getDb(), identity.userId);
  if (organizations.length === 0) {
    return error("Active organization membership is required", 403);
  }
  if (!hasSingleActiveMobileOrganization(organizations)) {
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
    user: { id: identity.userId, email, name, image },
    organizations,
  }, { headers });
}
