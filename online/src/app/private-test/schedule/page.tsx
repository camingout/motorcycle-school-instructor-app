import { redirect } from "next/navigation";
import {
  getAvailableOrganizationsForCurrentUser,
  getCurrentOrganizationContext,
} from "@/lib/organization-context";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";
import { OrganizationWeeklyScheduleEditor } from "./organization-weekly-schedule-editor";
import { OrganizationScheduleExceptionsEditor } from "./organization-schedule-exceptions-editor";

export default async function ScheduleSettingsPage() {
  const context = await getCurrentOrganizationContext();
  if (!context) {
    const organizations = await getAvailableOrganizationsForCurrentUser();
    redirect(organizations.length > 1 ? "/private-test/organizations" : "/sign-in");
  }
  if (context.role !== "owner" && context.role !== "admin") {
    redirect("/private-test");
  }

  return <main className="shell"><OrganizationWeeklyScheduleEditor /><OrganizationScheduleExceptionsEditor /><WeeklyScheduleEditor key={context.organizationId} organizationId={context.organizationId} /></main>;
}
