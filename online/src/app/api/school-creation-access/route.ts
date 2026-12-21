import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { and, eq } from "drizzle-orm";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { schoolCreationAccess, organizationMembers, organizations, platformAdminAuditLogs } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const db = getDb();
  const [owned] = await db.select({ id: organizationMembers.organizationId })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.role, "owner"), eq(organizations.organizationType, "school")))
    .limit(1);
  if (owned) return NextResponse.json({ status: "owned" }, { headers });
  const [access] = await db.select({
    status: schoolCreationAccess.status,
    requestedAt: schoolCreationAccess.requestedAt,
    approvedAt: schoolCreationAccess.approvedAt,
    revokedAt: schoolCreationAccess.revokedAt,
  }).from(schoolCreationAccess).where(eq(schoolCreationAccess.userId, userId)).limit(1);
  return NextResponse.json({ ...access, status: access?.status ?? "not_requested" }, { headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers });
  }
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const email = session?.user?.email?.trim().toLowerCase();
  if (!userId || !email) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const db = getDb();
  const [owned] = await db.select({ id: organizationMembers.organizationId })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.role, "owner"), eq(organizations.organizationType, "school")))
    .limit(1);
  if (owned) return NextResponse.json({ error: "Цей акаунт уже має школу." }, { status: 409, headers });

  const [existing] = await db.select().from(schoolCreationAccess)
    .where(eq(schoolCreationAccess.userId, userId)).limit(1);
  if (existing && existing.status !== "revoked") return NextResponse.json({ status: existing.status }, { status: 200, headers });
  if (existing?.status === "revoked") {
    await db.transaction(async (tx) => {
      await tx.update(schoolCreationAccess).set({
        status: "pending", approvedAt: null, approvedByUserId: null, consumedAt: null,
        organizationId: null, revokedAt: null, revokedByUserId: null, requestedAt: new Date(),
      }).where(and(eq(schoolCreationAccess.id, existing.id), eq(schoolCreationAccess.status, "revoked")));
      await tx.insert(platformAdminAuditLogs).values({
        actorUserId: userId, targetUserId: userId, targetEmail: email,
        action: "school_creation_access_requested",
        details: { approvalType: "manual_payment_confirmation", afterRevocation: true },
      });
    });
    return NextResponse.json({ status: "pending" }, { status: 200, headers });
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(schoolCreationAccess).values({ userId, email, status: "pending" });
      await tx.insert(platformAdminAuditLogs).values({ actorUserId: userId, targetUserId: userId, targetEmail: email, action: "school_creation_access_requested", details: { approvalType: "manual_payment_confirmation" } });
    });
    return NextResponse.json({ status: "pending" }, { status: 201, headers });
  } catch (error) {
    // A unique user_id constraint makes repeated submissions idempotent.
    const [current] = await db.select({ status: schoolCreationAccess.status }).from(schoolCreationAccess)
      .where(eq(schoolCreationAccess.userId, userId)).limit(1);
    if (current) return NextResponse.json({ status: current.status }, { headers });
    console.error("School creation access request failed", error);
    return NextResponse.json({ error: "Не вдалося надіслати запит. Спробуйте ще раз." }, { status: 500, headers });
  }
}
