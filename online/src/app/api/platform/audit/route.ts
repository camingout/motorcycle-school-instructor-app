import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { platformAdminAuditLogs } from "@/lib/db/schema";
import { requirePlatformAccess } from "@/lib/platform-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const access = await requirePlatformAccess(["super_admin", "admin", "support", "viewer"]);
  if (!access) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rows = await getDb().select({
    actorUserId: platformAdminAuditLogs.actorUserId,
    targetEmail: platformAdminAuditLogs.targetEmail,
    action: platformAdminAuditLogs.action,
    details: platformAdminAuditLogs.details,
    createdAt: platformAdminAuditLogs.createdAt,
  }).from(platformAdminAuditLogs).orderBy(desc(platformAdminAuditLogs.createdAt)).limit(100);
  return NextResponse.json({ events: rows }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}
