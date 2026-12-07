import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";

export default async function ScheduleSettingsPage() {
  const session = await getServerSession(authOptions);
  const allowed = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!session?.user?.email || session.user.email.toLowerCase() !== allowed) redirect("/sign-in");
  return <main className="shell"><WeeklyScheduleEditor /></main>;
}
