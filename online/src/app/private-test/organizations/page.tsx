import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { OrganizationSelector } from "../organization-selector";

export default async function OrganizationsPage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  if (organizations.length === 0) redirect("/sign-in");
  if (organizations.length === 1) redirect("/private-test");

  return <OrganizationSelector organizations={organizations} />;
}
