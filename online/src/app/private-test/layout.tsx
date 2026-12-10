import type { ReactNode } from "react";
import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { PrivateTestHeader } from "./private-test-header";

export default async function PrivateTestLayout({ children }: { children: ReactNode }) {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  const showOrganizations = organizations.some(organization => organization.organizationType !== "private_instructor");
  return (
    <>
      <PrivateTestHeader showOrganizations={showOrganizations} />
      {children}
    </>
  );
}
