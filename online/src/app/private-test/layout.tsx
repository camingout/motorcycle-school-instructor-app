import type { ReactNode } from "react";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { PrivateTestHeader } from "./private-test-header";
import { SchoolContextProvider } from "./school-context-provider";

export default async function PrivateTestLayout({ children }: { children: ReactNode }) {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  const showOrganizations = organizations.some(organization => organization.organizationType !== "private_instructor");
  const context = await getCurrentOrganizationContext();
  const canManageLearning = context?.role === "owner" || context?.role === "admin";
  return (
    <SchoolContextProvider organizationId={context?.organizationId ?? ""}>
      <PrivateTestHeader showOrganizations={showOrganizations} canManageLearning={canManageLearning} hasMultipleOrganizations={organizations.length > 1} />
      {children}
    </SchoolContextProvider>
  );
}
