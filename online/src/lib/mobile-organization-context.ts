import "server-only";

import { getDb } from "@/lib/db";
import { listAvailableOrganizationsForUser, findActiveOrganizationMembership } from "@/lib/organization-repository";
import { verifyMobileAccessToken } from "@/lib/mobile-auth";

export type MobileInstructorOrganizationContext = {
  userId: string;
  email: string;
  organizationId: string;
  organizationName: string;
  organizationType: string;
  role: "owner" | "admin" | "instructor";
  instructorId: string;
};

/**
 * Resolves every active organization membership for the authenticated mobile user.
 * The organization list is always derived from the verified token subject; client
 * supplied organization IDs are never treated as authorization.
 */
export async function getMobileOrganizationContexts(
  authorization: string | null,
): Promise<MobileInstructorOrganizationContext[]> {
  if (!authorization?.startsWith("Bearer ")) return [];

  const token = authorization.slice("Bearer ".length).trim();
  const claims = verifyMobileAccessToken(token);
  if (!claims) return [];

  const db = getDb();
  const available = await listAvailableOrganizationsForUser(db, claims.sub);
  const memberships = await Promise.all(available.map(async (organization) => {
    const membership = await findActiveOrganizationMembership(
      db,
      claims.sub,
      organization.organizationId,
    );
    if (!membership?.instructorId) return null;
    return {
      userId: claims.sub,
      email: claims.email,
      organizationId: membership.organizationId,
      organizationName: membership.organizationName,
      organizationType: organization.organizationType,
      role: membership.role,
      instructorId: membership.instructorId,
    } satisfies MobileInstructorOrganizationContext;
  }));

  return memberships.filter(
    (membership): membership is MobileInstructorOrganizationContext => membership !== null,
  );
}

/**
 * Legacy single-organization resolver. Existing endpoints remain deliberately
 * single-tenant until they are migrated to an explicitly multi-organization API.
 */
export async function getMobileOrganizationContextForOrganization(
  authorization: string | null,
  organizationId: string,
) {
  const contexts = await getMobileOrganizationContexts(authorization);
  return contexts.find((context) => context.organizationId === organizationId) ?? null;
}

export async function getMobileOrganizationContext(authorization: string | null) {
  const contexts = await getMobileOrganizationContexts(authorization);
  return contexts.length === 1 ? contexts[0] : null;
}
