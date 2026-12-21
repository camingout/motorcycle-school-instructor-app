import { and, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, organizationMembers, users } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET() {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return NextResponse.json({ error: "Organization administrator access required" }, { status: 403, headers });

  const rows = await getDb().select({
    id: organizationMembers.id,
    userId: organizationMembers.userId,
    email: users.email,
    fullName: users.fullName,
    role: organizationMembers.role,
    status: organizationMembers.status,
    joinedAt: organizationMembers.joinedAt,
    instructorId: instructors.id,
    instructorName: instructors.displayName,
    instructorIsActive: instructors.isActive,
  }).from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .leftJoin(instructors, and(
      eq(instructors.organizationId, organizationMembers.organizationId),
      eq(instructors.userId, organizationMembers.userId),
    ))
    .where(and(
      eq(organizationMembers.organizationId, context.organizationId),
      ne(organizationMembers.status, "left"),
    ));

  return NextResponse.json({
    members: rows.map(({ userId, ...member }) => ({
      ...member,
      isCurrentUser: userId === context.userId,
    })),
    actorRole: context.role,
  }, { headers });
}
