import { and, eq, isNull } from "drizzle-orm";
import type { getDb } from "./db";
import {
  instructors,
  organizationMembers,
  organizations,
} from "./db/schema.ts";
import { hasOrganizationRole, type OrganizationRole } from "./tenant-policy.ts";

type Database = ReturnType<typeof getDb>;

export type AvailableOrganizationRecord = {
  organizationId: string;
  organizationName: string;
  organizationType: string;
  role: OrganizationRole;
  instructorId: string | null;
};

/**
 * Queries only active memberships belonging to the supplied authenticated user.
 * The caller must derive userId from the verified server session.
 */
export async function listAvailableOrganizationsForUser(
  db: Database,
  userId: string,
): Promise<AvailableOrganizationRecord[]> {
  const memberships = await db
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

/** Revalidates one tenant membership and organization status at use time. */
export async function findActiveOrganizationMembership(
  db: Database,
  userId: string,
  organizationId: string,
) {
  const [membership] = await db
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
  return { ...membership, role: membership.role as OrganizationRole };
}
