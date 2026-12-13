import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { and, eq, sql } from "drizzle-orm";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ACTIVE_ORGANIZATION_COOKIE, getActiveOrganizationCookieOptions } from "@/lib/organization-context";
import { organizationMembers, organizations, schools, schoolCreationAccess, platformAdminAuditLogs } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const ALREADY_OWNS_SCHOOL = "Ви вже створили мотошколу з цього акаунта. Один акаунт може бути власником лише однієї мотошколи.";

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const email = session?.user?.email?.trim().toLowerCase();
  if (!userId || !email) return error("Unauthorized", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Invalid JSON body", 400);
  }

  const name = typeof body === "object" && body !== null && "name" in body
    ? (body as { name?: unknown }).name
    : null;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 160) {
    return error("Назва мотошколи має містити від 1 до 160 символів.", 400);
  }

  try {
    const db = getDb();
    const result = await db.transaction(async (tx) => {
      // Serialize creation attempts for this account so two concurrent requests
      // cannot both pass the one-owner-school check.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);

      const [existingOwner] = await tx
        .select({ organizationId: organizationMembers.organizationId })
        .from(organizationMembers)
        .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
        .where(and(
          eq(organizationMembers.userId, userId),
          eq(organizationMembers.role, "owner"),
          eq(organizations.organizationType, "school"),
        ))
        .limit(1);

      if (existingOwner) return { kind: "already_exists" as const };

      const [access] = await tx.select().from(schoolCreationAccess)
        .where(eq(schoolCreationAccess.userId, userId)).limit(1);
      if (!access || access.status !== "approved") return { kind: "payment_required" as const };

      const [organization] = await tx.insert(organizations).values({
        name: name.trim(),
        organizationType: "school",
        timezone: "Europe/Kyiv",
      }).returning({
        organizationId: organizations.id,
        organizationName: organizations.name,
        organizationType: organizations.organizationType,
      });

      // Every organization starts with exactly one main school. Additional locations
      // are created later as branches through /api/organizations/schools.
      await tx.insert(schools).values({
        organizationId: organization.organizationId,
        name: organization.organizationName,
        color: "#64748B",
        isActive: true,
        isMain: true,
      });

      const [consumed] = await tx.update(schoolCreationAccess).set({
        status: "consumed", consumedAt: new Date(), organizationId: organization.organizationId,
      }).where(and(eq(schoolCreationAccess.id, access.id), eq(schoolCreationAccess.status, "approved")))
        .returning({ id: schoolCreationAccess.id });
      if (!consumed) throw new Error("School creation approval was already consumed");

      await tx.insert(platformAdminAuditLogs).values({ actorUserId: userId, targetUserId: userId, targetEmail: email, action: "school_created", details: { organizationId: organization.organizationId, schoolCreationAccessId: access.id } });\n\n      await tx.insert(organizationMembers).values({
        organizationId: organization.organizationId,
        userId,
        role: "owner",
        status: "active",
        joinedAt: new Date(),
      });

      return { kind: "created" as const, organization };
    });

    if (result.kind === "already_exists") return error(ALREADY_OWNS_SCHOOL, 409);
    if (result.kind === "payment_required") return error("Спочатку надішліть запит і дочекайтеся підтвердження оплати адміністратором.", 403);

    const cookieStore = await cookies();
    cookieStore.set(
      ACTIVE_ORGANIZATION_COOKIE,
      result.organization.organizationId,
      getActiveOrganizationCookieOptions(),
    );
    return NextResponse.json({ organization: result.organization, role: "owner" }, { status: 201, headers });
  } catch (cause) {
    console.error("Organization creation failed", cause);
    return error("Не вдалося створити мотошколу. Спробуйте ще раз.", 500);
  }
}
