import "server-only";

import { getDb } from "@/lib/db";
import { listAvailableOrganizationsForUser, findActiveOrganizationMembership } from "@/lib/organization-repository";
import { verifyMobileAccessToken } from "@/lib/mobile-auth";

/**
 * Resolves a mobile bearer token to the user's current active organization.
 * Organization IDs supplied by clients are never treated as authorization.
 * Until a trusted organization selector exists, mobile sessions require exactly one active membership.
 */
export async function getMobileOrganizationContext(authorization: string | null) {
  if (!authorization?.startsWith("Bearer ")) return null;

  const token = authorization.slice("Bearer ".length).trim();
  const claims = verifyMobileAccessToken(token);
  if (!claims) return null;

  const db = getDb();
  const organizations = await listAvailableOrganizationsForUser(db, claims.sub);
  if (organizations.length !== 1) return null;

  const membership = await findActiveOrganizationMembership(
    db,
    claims.sub,
    organizations[0].organizationId,
  );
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
