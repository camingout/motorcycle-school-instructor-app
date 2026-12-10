import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { LearningCatalog } from "./learning-catalog";

export default async function LearningPage() {
  const context = await getCurrentOrganizationContext();
  if (!context) {
    const organizations = await getAvailableOrganizationsForCurrentUser();
    redirect(organizations.length > 1 ? "/private-test/organizations" : "/sign-in");
  }
  if (context.role !== "owner" && context.role !== "admin") redirect("/private-test");
  return <main className="shell"><LearningCatalog /></main>;
}
