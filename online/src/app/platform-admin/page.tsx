import { redirect } from "next/navigation";
import { getPlatformAccess } from "@/lib/platform-admin";
import { PlatformAdminPanel } from "./platform-admin-panel";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  const access = await getPlatformAccess();
  if (!access) redirect("/sign-in");
  return <PlatformAdminPanel role={access.role} email={access.email} />;
}
