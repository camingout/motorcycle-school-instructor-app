import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { StudentsDirectory } from "./students-directory";

export default async function StudentsPage() {
  const context = await getCurrentOrganizationContext();
  if (!context) {
    const organizations = await getAvailableOrganizationsForCurrentUser();
    redirect(organizations.length > 1 ? "/private-test/organizations" : "/sign-in");
  }
  if (context.role === "instructor") redirect("/workspace/instructor");
  return <main className="shell"><StudentsDirectory /></main>;
}
