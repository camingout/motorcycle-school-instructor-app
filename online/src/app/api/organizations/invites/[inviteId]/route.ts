import { and, eq, isNull, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { organizationInvites } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ inviteId: string }> },
) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers });
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return NextResponse.json({ error: "Organization administrator access required" }, { status: 403, headers });

  const { inviteId } = await params;
  if (!UUID.test(inviteId)) return NextResponse.json({ error: "Invalid invitation" }, { status: 400, headers });

  const now = new Date();
  const [revoked] = await getDb().update(organizationInvites)
    .set({ expiresAt: now })
    .where(and(
      eq(organizationInvites.id, inviteId),
      eq(organizationInvites.organizationId, context.organizationId),
      ...(context.role === "admin" ? [eq(organizationInvites.role, "instructor")] : []),
      isNull(organizationInvites.acceptedAt),
      gt(organizationInvites.expiresAt, now),
    ))
    .returning({ id: organizationInvites.id });

  if (!revoked) return NextResponse.json({ error: "Invitation not found or no longer active" }, { status: 404, headers });
  return NextResponse.json({ revoked: true }, { headers });
}
