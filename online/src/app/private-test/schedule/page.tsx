import { redirect } from "next/navigation";
import {
  getAvailableOrganizationsForCurrentUser,
  getCurrentOrganizationContext,
} from "@/lib/organization-context";
import { ScheduleSettingsTabs } from "./schedule-settings-tabs";
import { LessonTimeChangeNotificationsPanel } from "./lesson-time-change-notifications-panel";

export default async function ScheduleSettingsPage() {
  const context = await getCurrentOrganizationContext();
  if (!context) {
    const organizations = await getAvailableOrganizationsForCurrentUser();
    redirect(organizations.length > 1 ? "/private-test/organizations" : "/sign-in");
  }
  if (context.role !== "owner" && context.role !== "admin") {
    redirect("/private-test");
  }

  return (
    <main className="shell schedule-settings-shell">
      <LessonTimeChangeNotificationsPanel />
      <ScheduleSettingsTabs
        organizationId={context.organizationId}
      />
    </main>
  );
}
