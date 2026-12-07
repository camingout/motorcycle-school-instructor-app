import type { OrganizationContext } from "../organization-context";
import { hasOrganizationRole, type OrganizationRole } from "../tenant-policy";

export type GoogleCalendarInstructorScope = {
  userId: string;
  organizationId: string;
  instructorId: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Allows a Google connection only for the active instructor profile already
 * linked to the authenticated user in the selected organization context.
 *
 * Organization roles do not grant delegation to another instructor's profile.
 * The context must come from getCurrentOrganizationContext(), whose repository
 * query joins instructors on both organizationId and userId and requires active.
 */
export function resolveGoogleCalendarInstructorScope(
  context: Pick<OrganizationContext, "userId" | "organizationId" | "instructorId" | "role"> | null,
): GoogleCalendarInstructorScope | null {
  if (!context || !hasOrganizationRole(context.role)) return null;
  if (
    !UUID_PATTERN.test(context.userId) ||
    !UUID_PATTERN.test(context.organizationId) ||
    !context.instructorId ||
    !UUID_PATTERN.test(context.instructorId)
  ) {
    return null;
  }

  return {
    userId: context.userId,
    organizationId: context.organizationId,
    instructorId: context.instructorId,
  };
}

export const GOOGLE_CALENDAR_SELF_SERVICE_ROLES: readonly OrganizationRole[] = [
  "owner",
  "admin",
  "instructor",
];
