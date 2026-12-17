import type { ReactNode } from "react";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { PrivateTestHeader } from "@/app/private-test/private-test-header";
import { SchoolContextProvider } from "@/app/private-test/school-context-provider";
import { NotificationSoundProvider } from "@/app/private-test/notification-sound-provider";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [organizations, context] = await Promise.all([getAvailableOrganizationsForCurrentUser(), getCurrentOrganizationContext()]);
  const canManageWorkspace = context?.role === "owner" || context?.role === "admin";
  const showOrganizations = canManageWorkspace && organizations.some((organization) => organization.organizationType !== "private_instructor");
  return (
    <NotificationSoundProvider>
      <SchoolContextProvider organizationId={context?.organizationId ?? ""}>
        <div className="instructor-app-shell">
          <PrivateTestHeader showOrganizations={showOrganizations} canManageLearning={canManageWorkspace} hasMultipleOrganizations={canManageWorkspace && organizations.length > 1} hasPersonalWorkspace={organizations.some((organization) => organization.organizationType === "private_instructor")} />
          <div className="instructor-app-main">{children}</div>
        </div>
      </SchoolContextProvider>
    </NotificationSoundProvider>
  );
}
