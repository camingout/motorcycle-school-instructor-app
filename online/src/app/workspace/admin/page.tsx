import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { PrivateTestContent } from "@/app/private-test/private-test-content";

export default async function AdminWorkspacePage() {
  const [organizations, context] = await Promise.all([
    getAvailableOrganizationsForCurrentUser(),
    getCurrentOrganizationContext(),
  ]);
  if (!context || context.role !== "admin") redirect("/private-test");
  if (context.organizationType === "private_instructor") redirect("/workspace/personal");
  return <PrivateTestContent email={context.email} organizationName={context.organizationName} role={context.role} organizationsCount={organizations.length} />;
}
