import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { schoolCreationAccess, platformAdminAuditLogs } from "@/lib/db/schema";
import { requirePlatformAccess } from "@/lib/platform-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
function error(message: string, status: number) { return NextResponse.json({ error: message }, { status, headers }); }
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
export async function GET() {
  const access = await requirePlatformAccess(["super_admin"]);
  if (!access) return error("Forbidden", 403);
  const requests = await getDb().select({
    id: schoolCreationAccess.id, userId: schoolCreationAccess.userId, email: schoolCreationAccess.email,
    status: schoolCreationAccess.status, requestedAt: schoolCreationAccess.requestedAt,
    approvedAt: schoolCreationAccess.approvedAt,
  }).from(schoolCreationAccess).orderBy(desc(schoolCreationAccess.requestedAt));
  return NextResponse.json({ requests }, { headers });
}
export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const access = await requirePlatformAccess(["super_admin"]);
  if (!access) return error("Only Super Admin can confirm payment", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON", 400); }
  const id = typeof body === "object" && body !== null && "requestId" in body ? (body as { requestId?: unknown }).requestId : null;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return error("Invalid request ID", 400);
  const result = await getDb().transaction(async (tx) => {
    const [target] = await tx.select().from(schoolCreationAccess).where(eq(schoolCreationAccess.id, id)).limit(1);
    if (!target || target.status !== "pending") return null;
    const [updated] = await tx.update(schoolCreationAccess).set({
      status: "approved", approvedAt: new Date(), approvedByUserId: access.userId, revokedAt: null, revokedByUserId: null,
    }).where(and(eq(schoolCreationAccess.id, id), eq(schoolCreationAccess.status, "pending"))).returning({ id: schoolCreationAccess.id });
    if (!updated) return null;
    await tx.insert(platformAdminAuditLogs).values({
      actorUserId: access.userId, targetUserId: target.userId, targetEmail: target.email,
      action: "school_creation_access_approved",
      details: { requestId: id, approvalType: "manual_payment_confirmation" },
    });
    return true;
  });
  if (!result) return error("Запит не знайдено або його вже опрацьовано.", 409);
  return NextResponse.json({ success: true }, { headers });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const access = await requirePlatformAccess(["super_admin"]);
  if (!access) return error("Only Super Admin can revoke school creation access", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON", 400); }
  const id = typeof body === "object" && body !== null && "requestId" in body ? (body as { requestId?: unknown }).requestId : null;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return error("Invalid request ID", 400);
  const result = await getDb().transaction(async (tx) => {
    const [target] = await tx.select().from(schoolCreationAccess).where(eq(schoolCreationAccess.id, id)).limit(1);
    if (!target || target.status !== "approved") return null;
    const now = new Date();
    const [updated] = await tx.update(schoolCreationAccess).set({
      status: "revoked", approvedAt: null, approvedByUserId: null, consumedAt: null,
      organizationId: null, revokedAt: now, revokedByUserId: access.userId,
    }).where(and(eq(schoolCreationAccess.id, id), eq(schoolCreationAccess.status, "approved")))
      .returning({ id: schoolCreationAccess.id });
    if (!updated) return null;
    await tx.insert(platformAdminAuditLogs).values({
      actorUserId: access.userId, targetUserId: target.userId, targetEmail: target.email,
      action: "school_creation_access_revoked",
      details: { requestId: id, previousStatus: "approved" },
    });
    return true;
  });
  if (!result) return error("Дозвіл не знайдено, вже використано або він неактивний.", 409);
  return NextResponse.json({ revoked: true }, { headers });
}
