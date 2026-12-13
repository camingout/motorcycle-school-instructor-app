import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { OrganizationSelector } from "./organization-selector";
import { PrivateTestContent } from "./private-test-content";

export default async function PrivateTestPage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  if (organizations.length === 0) redirect("/sign-in");

  const context = await getCurrentOrganizationContext();
  if (!context) {
    if (organizations.every((organization) => organization.role === "instructor")) {
      redirect("/workspace/instructor");
    }
    return <OrganizationSelector organizations={organizations} />;
  }

  if (context.role === "instructor") redirect("/workspace/instructor");
  if (context.organizationType === "private_instructor") redirect("/workspace/personal");
  if (context.role === "owner") redirect("/workspace/owner");
  if (context.role === "admin") redirect("/workspace/admin");

  return <PrivateTestContent email={context.email} organizationName={context.organizationName} role={context.role} organizationsCount={organizations.length} />;
}
