import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { instructorCalendarProposals } from "@/lib/db/schema";
import { getRequestOrganizationContext } from "@/lib/organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ proposalId: string }> },
) {
  if (!(request.headers.get("authorization")?.startsWith("Bearer ") ?? false)) {
    return error("Mobile instructor session required", 401);
  }
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized or organization not selected", 401);
  if (!context.instructorId) return error("Active instructor profile required", 403);

  const { proposalId } = await params;
  if (!UUID.test(proposalId)) return error("Invalid proposal", 400);

  const now = new Date();
  const result = await getDb().transaction(async (tx) => {
    const [scope] = await tx.select({
      instructorId: instructorCalendarProposals.instructorId,
    }).from(instructorCalendarProposals).where(and(
      eq(instructorCalendarProposals.id, proposalId),
      eq(instructorCalendarProposals.organizationId, context.organizationId),
      eq(instructorCalendarProposals.createdByUserId, context.userId),
    )).limit(1);
    if (!scope) return { error: "Proposal not found", status: 404 } as const;

    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${context.organizationId + ":" + scope.instructorId}))`);
    const [proposal] = await tx.select({
      id: instructorCalendarProposals.id,
      status: instructorCalendarProposals.status,
      expiresAt: instructorCalendarProposals.expiresAt,
    }).from(instructorCalendarProposals).where(and(
      eq(instructorCalendarProposals.id, proposalId),
      eq(instructorCalendarProposals.organizationId, context.organizationId),
      eq(instructorCalendarProposals.createdByUserId, context.userId),
    )).limit(1);

    if (!proposal) return { error: "Proposal not found", status: 404 } as const;
    if (proposal.status !== "pending") return { error: "Proposal is no longer pending", status: 409 } as const;
    if (proposal.expiresAt <= now) {
      await tx.update(instructorCalendarProposals).set({
        status: "expired",
        resolvedAt: now,
        version: sql`${instructorCalendarProposals.version} + 1`,
        updatedAt: now,
      }).where(eq(instructorCalendarProposals.id, proposal.id));
      return { error: "Proposal has expired", status: 410 } as const;
    }

    const [updated] = await tx.update(instructorCalendarProposals).set({
      status: "withdrawn",
      resolvedAt: now,
      version: sql`${instructorCalendarProposals.version} + 1`,
      updatedAt: now,
    }).where(and(
      eq(instructorCalendarProposals.id, proposal.id),
      eq(instructorCalendarProposals.status, "pending"),
    )).returning({
      id: instructorCalendarProposals.id,
      status: instructorCalendarProposals.status,
      version: instructorCalendarProposals.version,
    });
    if (!updated) throw new Error("PROPOSAL_CHANGED_CONCURRENTLY");
    return { proposal: updated };
  }).catch((cause) => {
    if (cause instanceof Error && cause.message === "PROPOSAL_CHANGED_CONCURRENTLY") {
      return { error: "Proposal changed concurrently; reload and try again", status: 409 } as const;
    }
    throw cause;
  });

  if ("error" in result && typeof result.error === "string" && typeof result.status === "number") {
    return error(result.error, result.status);
  }
  return NextResponse.json(result, { headers });
}
