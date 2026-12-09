import { redirect } from "next/navigation";
import {
  getAvailableOrganizationsForCurrentUser,
  getCurrentOrganizationContext,
} from "@/lib/organization-context";
import { OrganizationSelector } from "./organization-selector";
import { SignOutButton } from "./sign-out-button";
import { PrivateTestContent } from "./private-test-content";

export default async function PrivateTestPage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  if (organizations.length === 0) redirect("/sign-in");

  const context = await getCurrentOrganizationContext();
  if (!context) {
    return <OrganizationSelector organizations={organizations} />;
  }

  return <PrivateTestContent email={context.email} organizationName={context.organizationName} role={context.role} organizationsCount={organizations.length} />;
}
