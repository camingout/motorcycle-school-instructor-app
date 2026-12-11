import { redirect } from "next/navigation";
import {
  getAvailableOrganizationsForCurrentUser,
  getCurrentOrganizationContext,
} from "@/lib/organization-context";
import { OrganizationSelector } from "../organization-selector";

export default async function SwitchOrganizationPage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  if (organizations.length === 0) redirect("/sign-in");
  if (organizations.length === 1) redirect("/private-test");

  const context = await getCurrentOrganizationContext();
  return (
    <OrganizationSelector
      organizations={organizations}
      selectedOrganizationId={context?.organizationId ?? null}
    />
  );
}
