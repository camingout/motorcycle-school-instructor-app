import type { ReactNode } from "react";
import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { PrivateTestHeader } from "./private-test-header";

export default async function PrivateTestLayout({ children }: { children: ReactNode }) {
  const organizations = await getAvailableOrganizationsForCurrentUser();

  return (
    <>
      <PrivateTestHeader hasMultipleOrganizations={organizations.length > 1} />
      {children}
    </>
  );
}
