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
