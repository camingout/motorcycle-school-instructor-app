import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, organizationMembers, users } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ memberId: string }> },
) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext();
  if (!context) return error("Organization membership required", 403);

  const { memberId } = await params;
  if (!UUID.test(memberId)) return error("Invalid member", 400);

  const result = await getDb().transaction(async (tx) => {
    const [member] = await tx.select({
      id: organizationMembers.id,
      userId: organizationMembers.userId,
      role: organizationMembers.role,
      status: organizationMembers.status,
    }).from(organizationMembers).where(and(
      eq(organizationMembers.id, memberId),
      eq(organizationMembers.organizationId, context.organizationId),
    )).limit(1);

    if (!member) return { error: "Membership not found", status: 404 } as const;
    const removingAnotherMember = member.userId !== context.userId;
    if (removingAnotherMember && context.role !== "owner") {
      return { error: "Only the school owner can remove another member", status: 403 } as const;
    }
    if (member.role === "owner") {
      return { error: "Owner membership cannot be removed", status: 409 } as const;
    }
    if (member.status === "left") return { left: true } as const;

    await tx.update(organizationMembers).set({ status: "left" })
      .where(eq(organizationMembers.id, member.id));
    await tx.update(instructors).set({ isActive: false, updatedAt: new Date() })
      .where(and(
        eq(instructors.organizationId, context.organizationId),
        eq(instructors.userId, member.userId),
      ));
    return { left: true, removed: removingAnotherMember } as const;
  });

  if ("error" in result && typeof result.error === "string" && typeof result.status === "number") {
    return error(result.error, result.status);
  }
  return NextResponse.json(result, { headers });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ memberId: string }> },
) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const { memberId } = await params;
  if (!UUID.test(memberId)) return error("Invalid member", 400);

  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const record = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  if (record.role === undefined && record.status === undefined) return error("No member changes supplied", 400);
  if (record.role !== undefined && record.role !== "admin" && record.role !== "instructor") {
    return error("Role must be admin or instructor", 400);
  }
  if (record.status !== undefined && record.status !== "active" && record.status !== "suspended") {
    return error("Status must be active or suspended", 400);
  }

  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [member] = await tx.select({
      id: organizationMembers.id,
      userId: organizationMembers.userId,
      role: organizationMembers.role,
      status: organizationMembers.status,
    }).from(organizationMembers).where(and(
      eq(organizationMembers.id, memberId),
      eq(organizationMembers.organizationId, context.organizationId),
    )).limit(1);
    if (!member) return { error: "Member not found", status: 404 } as const;
    if (member.userId === context.userId) return { error: "You cannot change your own membership here", status: 409 } as const;
    if (member.role === "owner") return { error: "Owner membership cannot be changed here", status: 403 } as const;
    if (context.role === "admin" && member.role !== "instructor") {
      return { error: "Admins can manage instructor memberships only", status: 403 } as const;
    }
    if (record.role === "admin" && context.role !== "owner") {
      return { error: "Only the owner can assign the admin role", status: 403 } as const;
    }

    const nextRole = (record.role as "admin" | "instructor" | undefined) ?? member.role;
    const nextStatus = (record.status as "active" | "suspended" | undefined) ?? member.status;
    const [updated] = await tx.update(organizationMembers).set({
      role: nextRole,
      status: nextStatus,
      ...(nextStatus === "active" && member.status !== "active" ? { joinedAt: new Date() } : {}),
    }).where(eq(organizationMembers.id, member.id)).returning({
      id: organizationMembers.id,
      role: organizationMembers.role,
      status: organizationMembers.status,
    });

    if (nextRole === "instructor") {
      const [user] = await tx.select({ email: users.email, fullName: users.fullName })
        .from(users).where(eq(users.id, member.userId)).limit(1);
      if (user) {
        const now = new Date();
        await tx.insert(instructors).values({
          organizationId: context.organizationId,
          userId: member.userId,
          displayName: user.fullName?.trim() || user.email,
          email: user.email,
          isActive: nextStatus === "active",
        }).onConflictDoUpdate({
          target: [instructors.organizationId, instructors.userId],
          set: {
            displayName: user.fullName?.trim() || user.email,
            email: user.email,
            isActive: nextStatus === "active",
            updatedAt: now,
          },
        });
      }
    } else {
      await tx.update(instructors).set({
        isActive: nextStatus === "active",
        updatedAt: new Date(),
      }).where(and(
        eq(instructors.organizationId, context.organizationId),
        eq(instructors.userId, member.userId),
      ));
    }

    return { member: updated };
  });

  if ("error" in result && typeof result.error === "string") return error(result.error, result.status);
  return NextResponse.json(result, { headers });
}
