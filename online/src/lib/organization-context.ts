import "server-only";

import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  getMobileOrganizationContext,
  getMobileOrganizationContextForOrganization,
} from "@/lib/mobile-organization-context";
import {
  findActiveOrganizationMembership,
  listAvailableOrganizationsForUser,
} from "@/lib/organization-repository";
import { hasOrganizationRole, resolveActiveOrganizationId, type OrganizationRole } from "@/lib/tenant-policy";

export const ACTIVE_ORGANIZATION_COOKIE = "instructor_pro_active_org";
const ACTIVE_ORGANIZATION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AvailableOrganization = {
  organizationId: string;
  organizationName: string;
  organizationType: string;
  role: OrganizationRole;
  instructorId: string | null;
};

export type OrganizationContext = {
  userId: string;
  email: string;
  organizationId: string;
  organizationName: string;
  organizationType: string;
  role: OrganizationRole;
  instructorId: string | null;
};

/** Reads memberships for the authenticated user; never accepts an ID from the request. */
export async function getAvailableOrganizationsForCurrentUser(): Promise<AvailableOrganization[]> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !UUID_PATTERN.test(userId)) return [];

  return listAvailableOrganizationsForUser(getDb(), userId);
}

/**
 * Resolves the active tenant from a signed-in user's current memberships.
 * A single membership is unambiguous and can be used automatically.
 * Multiple memberships require a valid server-set HttpOnly selection cookie.
 */
export async function getCurrentOrganizationContext(): Promise<OrganizationContext | null> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const email = session?.user?.email?.trim().toLowerCase();
  if (!userId || !email || !UUID_PATTERN.test(userId)) return null;

  const available = await getAvailableOrganizationsForCurrentUser();
  if (available.length === 0) return null;

  const cookieStore = await cookies();
  const requestedOrganizationId = cookieStore.get(ACTIVE_ORGANIZATION_COOKIE)?.value;
  const organizationId = resolveActiveOrganizationId(available, requestedOrganizationId);

  if (!organizationId || !UUID_PATTERN.test(organizationId)) return null;

  // Re-check membership and organization status at resolution time. Cookie contents
  // are only a selector, never proof of authorization.
  const membership = await findActiveOrganizationMembership(
    getDb(),
    userId,
    organizationId,
  );

  if (!membership) return null;
  return {
    userId,
    email,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    organizationType: membership.organizationType,
    role: membership.role,
    instructorId: membership.instructorId,
  };
}


/**
 * Resolves a private API request from either a web session or a verified mobile
 * bearer token. Mobile organization membership is revalidated on every request.
 */
export async function getRequestOrganizationContext(request: Request): Promise<OrganizationContext | null> {
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    const requestedOrganizationId = request.headers.get("x-organization-id");
    if (requestedOrganizationId) {
      return getMobileOrganizationContextForOrganization(authorization, requestedOrganizationId);
    }
    return getMobileOrganizationContext(authorization);
  }

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const context = await getCurrentOrganizationContext();
  if (!context || context.userId !== session.user.id) return null;
  return context;
}

export async function requireOrganizationContext(
  allowedRoles?: readonly OrganizationRole[],
): Promise<OrganizationContext | null> {
  const context = await getCurrentOrganizationContext();
  if (!context || !hasOrganizationRole(context.role, allowedRoles)) return null;
  return context;
}

export function getActiveOrganizationCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: ACTIVE_ORGANIZATION_COOKIE_MAX_AGE,
  };
}

// CI validation: secure organization selection
// CI validation: organization context typing fix
// CI validation: organization selector
// CI validation: preserve active organization selection
