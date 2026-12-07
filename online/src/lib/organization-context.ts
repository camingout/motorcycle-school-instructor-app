import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  instructors,
  organizationMembers,
  organizations,
} from "@/lib/db/schema";
import { hasOrganizationRole, type OrganizationRole } from "@/lib/tenant-policy";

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
  role: OrganizationRole;
  instructorId: string | null;
};

/** Reads memberships for the authenticated user; never accepts an ID from the request. */
export async function getAvailableOrganizationsForCurrentUser(): Promise<AvailableOrganization[]> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || !UUID_PATTERN.test(userId)) return [];

  const memberships = await getDb()
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      organizationType: organizations.organizationType,
      role: organizationMembers.role,
      instructorId: instructors.id,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .leftJoin(
      instructors,
      and(
        eq(instructors.userId, organizationMembers.userId),
        eq(instructors.organizationId, organizations.id),
        eq(instructors.isActive, true),
      ),
    )
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.status, "active"),
        isNull(organizations.deletedAt),
      ),
    );

  return memberships
    .filter((membership) => hasOrganizationRole(membership.role))
    .map((membership) => ({
      ...membership,
      role: membership.role as OrganizationRole,
    }));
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
  const organizationId =
    available.length === 1
      ? available[0].organizationId
      : requestedOrganizationId;

  if (!organizationId || !UUID_PATTERN.test(organizationId)) return null;
  if (!available.some((organization) => organization.organizationId === organizationId)) {
    return null;
  }

  // Re-check membership and organization status at resolution time. Cookie contents
  // are only a selector, never proof of authorization.
  const [membership] = await getDb()
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      role: organizationMembers.role,
      instructorId: instructors.id,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .leftJoin(
      instructors,
      and(
        eq(instructors.userId, organizationMembers.userId),
        eq(instructors.organizationId, organizations.id),
        eq(instructors.isActive, true),
      ),
    )
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.status, "active"),
        isNull(organizations.deletedAt),
      ),
    )
    .limit(1);

  if (!membership || !hasOrganizationRole(membership.role)) return null;
  return {
    userId,
    email,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role as OrganizationRole,
    instructorId: membership.instructorId,
  };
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
