import { redirect } from "next/navigation";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { hasOrganizationRole } from "@/lib/tenant-policy";
import { OrganizationBackups } from "./organization-backups";

export default async function BackupsPage() {
  const context = await getCurrentOrganizationContext();
  if (!context) redirect("/sign-in");
  if (!hasOrganizationRole(context.role, ["owner", "admin"])) redirect("/private-test");
  return <main className="shell"><OrganizationBackups organizationName={context.organizationName} /></main>;
}
