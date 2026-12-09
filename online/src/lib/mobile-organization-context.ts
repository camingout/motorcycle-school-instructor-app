import "server-only";

import { getDb } from "@/lib/db";
import { listAvailableOrganizationsForUser, findActiveOrganizationMembership } from "@/lib/organization-repository";
import { verifyMobileAccessToken } from "@/lib/mobile-auth";

export type MobileInstructorOrganizationContext = {
  userId: string;
  email: string;
  organizationId: string;
  organizationName: string;
  role: "owner" | "admin" | "instructor";
  instructorId: string;
};

/**
 * Resolves every active organization membership for the authenticated mobile user.
 * Organization IDs are derived from the verified token, never trusted from the client.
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
    const membership = await findActiveOrganizationMembership(db, claims.sub, organization.organizationId);
    if (!membership?.instructorId) return null;
    return {
      userId: claims.sub,
      email: claims.email,
      organizationId: membership.organizationId,
      organizationName: membership.organizationName,
      role: membership.role,
      instructorId: membership.instructorId,
    } satisfies MobileInstructorOrganizationContext;
  }));

  return memberships.filter(
    (membership): membership is MobileInstructorOrganizationContext => membership !== null,
  );
}

/**
 * Legacy single-organization resolver. Kept behavior-compatible for existing APIs.
 */
export async function getMobileOrganizationContext(authorization: string | null) {
  if (!authorization?.startsWith("Bearer ")) return null;

  const token = authorization.slice("Bearer ".length).trim();
  const claims = verifyMobileAccessToken(token);
  if (!claims) return null;

  const db = getDb();
  const organizations = await listAvailableOrganizationsForUser(db, claims.sub);
  if (organizations.length !== 1) return null;

  const membership = await findActiveOrganizationMembership(db, claims.sub, organizations[0].organizationId);
  if (!membership) return null;

  return {
    userId: claims.sub,
    email: claims.email,
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    role: membership.role,
    instructorId: membership.instructorId,
  };
}
