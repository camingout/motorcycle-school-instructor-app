import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { OrganizationManagement } from "../organization-management";

export default async function OrganizationsPage() {
  const [organizations, context] = await Promise.all([
    getAvailableOrganizationsForCurrentUser(),
    getCurrentOrganizationContext(),
  ]);
  if (context?.role === "instructor" || organizations.length > 0 && organizations.every((organization) => organization.role === "instructor")) {
    redirect("/workspace/instructor");
  }
  return (
    <OrganizationManagement
      organizations={organizations}
      selectedOrganizationId={context?.organizationId ?? null}
      canManage={context?.role === "owner" || context?.role === "admin"}
      actorRole={context?.role ?? null}
      canManageInstructorProfile={Boolean(context && (context.role === "owner" || context.role === "admin"))}
      instructorProfileActive={Boolean(context?.instructorId)}
    />
  );
}
