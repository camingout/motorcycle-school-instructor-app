import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  instructors,
  organizationMembers,
  organizations,
  users,
} from "@/lib/db/schema";
import { hasOrganizationRole, isActiveMembership, type OrganizationRole } from "@/lib/tenant-policy";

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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Returns only organizations where this authenticated internal user currently
 * has an active membership. The userId must come from the server-side session,
 * never from request input.
 */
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
      membershipStatus: organizationMembers.status,
      instructorId: instructors.id,
      organizationCreatedAt: organizations.createdAt,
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
    )
    .orderBy(asc(organizations.createdAt));

  return memberships
    .filter(
      (membership) =>
        isActiveMembership(membership.membershipStatus) &&
        hasOrganizationRole(membership.role),
    )
    .map(({ membershipStatus: _membershipStatus, organizationCreatedAt: _createdAt, ...membership }) => ({
      ...membership,
      role: membership.role as OrganizationRole,
    }));
}

export async function getCurrentOrganizationContext(): Promise<OrganizationContext | null> {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return null;

  const [membership] = await getDb()
    .select({
      userId: users.id,
      email: users.email,
      organizationId: organizations.id,
      organizationName: organizations.name,
      role: organizationMembers.role,
      membershipStatus: organizationMembers.status,
      instructorId: instructors.id,
    })
    .from(users)
    .innerJoin(organizationMembers, eq(organizationMembers.userId, users.id))
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .leftJoin(
      instructors,
      and(
        eq(instructors.userId, users.id),
        eq(instructors.organizationId, organizations.id),
        eq(instructors.isActive, true),
      ),
    )
    .where(
      and(
        eq(users.email, email),
        eq(organizationMembers.status, "active"),
        isNull(organizations.deletedAt),
      ),
    )
    .orderBy(asc(organizations.createdAt))
    .limit(1);

  if (
    !membership ||
    !isActiveMembership(membership.membershipStatus) ||
    !hasOrganizationRole(membership.role)
  ) return null;

  const { membershipStatus: _membershipStatus, ...context } = membership;
  return { ...context, role: membership.role as OrganizationRole };
}

export async function requireOrganizationContext(
  allowedRoles?: readonly OrganizationRole[],
): Promise<OrganizationContext | null> {
  const context = await getCurrentOrganizationContext();
  if (!context || !hasOrganizationRole(context.role, allowedRoles)) return null;
  return context;
}
// CI validation: available organizations lookup
