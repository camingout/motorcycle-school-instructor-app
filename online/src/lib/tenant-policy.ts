export type OrganizationRole = "owner" | "admin" | "instructor";

export function isActiveMembership(status: string | null | undefined): boolean {
  return status === "active";
}

export function hasOrganizationRole(
  role: string | null | undefined,
  allowedRoles?: readonly OrganizationRole[],
): role is OrganizationRole {
  if (role !== "owner" && role !== "admin" && role !== "instructor") return false;
  return !allowedRoles || allowedRoles.includes(role);
}


export type OrganizationIdReference = {
  organizationId: string;
};

/** Finds an organization only within the authenticated user's already-scoped membership list. */
export function findAvailableOrganization<T extends OrganizationIdReference>(
  availableOrganizations: readonly T[],
  requestedOrganizationId: string,
): T | null {
  return availableOrganizations.find(
    (organization) => organization.organizationId === requestedOrganizationId,
  ) ?? null;
}

/** A single membership is unambiguous; multiple memberships require an explicit valid choice. */
export function resolveActiveOrganizationId(
  availableOrganizations: readonly OrganizationIdReference[],
  requestedOrganizationId?: string | null,
): string | null {
  if (availableOrganizations.length === 1) {
    return availableOrganizations[0].organizationId;
  }

  if (!requestedOrganizationId) return null;
  return findAvailableOrganization(availableOrganizations, requestedOrganizationId)
    ?.organizationId ?? null;
}

// CI validation: tenant-scoped organization selection
