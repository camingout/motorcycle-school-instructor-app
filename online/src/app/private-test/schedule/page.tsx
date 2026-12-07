import { redirect } from "next/navigation";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";

export default async function ScheduleSettingsPage() {
  const context = await getCurrentOrganizationContext();
  if (!context) redirect("/sign-in");

  return <main className="shell"><WeeklyScheduleEditor /></main>;
}
