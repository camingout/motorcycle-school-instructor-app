import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { OrganizationManagement } from "../organization-management";

export default async function OrganizationsPage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  return <OrganizationManagement organizations={organizations} />;
}
