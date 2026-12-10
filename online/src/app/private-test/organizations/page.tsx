import {
  getAvailableOrganizationsForCurrentUser,
  getCurrentOrganizationContext,
} from "@/lib/organization-context";
import { OrganizationManagement } from "../organization-management";

export default async function OrganizationsPage() {
  const [organizations, context] = await Promise.all([
    getAvailableOrganizationsForCurrentUser(),
    getCurrentOrganizationContext(),
  ]);
  return (
    <OrganizationManagement
      organizations={organizations}
      selectedOrganizationId={context?.organizationId ?? null}
      canManage={context?.role === "owner" || context?.role === "admin"}
      actorRole={context?.role ?? null}
      canCreateInstructorProfile={Boolean(
        context && (context.role === "owner" || context.role === "admin") && !context.instructorId
      )}
    />
  );
}
