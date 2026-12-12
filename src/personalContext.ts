/**
 * Personal Android lesson creation is always available.
 * Organization memberships authorize school-scoped operations, not the personal workspace.
 */
export type PersonalContextOrganization = { organizationType: string };

export function canCreatePersonalLessons(_organizations: readonly PersonalContextOrganization[] = []): boolean {
  return true;
}
