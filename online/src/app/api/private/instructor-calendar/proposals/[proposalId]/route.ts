import { and, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { enqueueLessonCalendarSync } from "@/lib/google-calendar/lesson-sync-queue";
import { instructorCalendarProposals, lessons } from "@/lib/db/schema";
import {
  getRequestOrganizationContext,
  requireOrganizationContext,
} from "@/lib/organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ proposalId: string }> },
) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const { proposalId } = await params;
  if (!UUID.test(proposalId)) return error("Invalid proposal", 400);

  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const decision = typeof body === "object" && body !== null && "decision" in body
    ? (body as { decision?: unknown }).decision
    : null;
  if (decision !== "accept" && decision !== "reject") return error("Decision must be accept or reject", 400);

  const now = new Date();
  try {
    const result = await getDb().transaction(async (tx) => {
      const [scope] = await tx.select({
        instructorId: instructorCalendarProposals.instructorId,
      }).from(instructorCalendarProposals).where(and(
        eq(instructorCalendarProposals.id, proposalId),
        eq(instructorCalendarProposals.organizationId, context.organizationId),
      )).limit(1);
      if (!scope) return { error: "Proposal not found", status: 404 } as const;

      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${context.organizationId + ":" + scope.instructorId}))`);

      const [proposal] = await tx.select({
        id: instructorCalendarProposals.id,
        instructorId: instructorCalendarProposals.instructorId,
        lessonId: instructorCalendarProposals.lessonId,
        originalStartsAt: instructorCalendarProposals.originalStartsAt,
        originalEndsAt: instructorCalendarProposals.originalEndsAt,
        proposedStartsAt: instructorCalendarProposals.proposedStartsAt,
        proposedEndsAt: instructorCalendarProposals.proposedEndsAt,
        expiresAt: instructorCalendarProposals.expiresAt,
        status: instructorCalendarProposals.status,
      }).from(instructorCalendarProposals).where(and(
        eq(instructorCalendarProposals.id, proposalId),
        eq(instructorCalendarProposals.organizationId, context.organizationId),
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

      const [lesson] = await tx.select({
        id: lessons.id,
        startsAt: lessons.startsAt,
        endsAt: lessons.endsAt,
      }).from(lessons).where(and(
        eq(lessons.id, proposal.lessonId),
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.instructorId, proposal.instructorId),
        isNull(lessons.deletedAt),
      )).limit(1);
      if (!lesson ||
          lesson.startsAt.getTime() !== proposal.originalStartsAt.getTime() ||
          lesson.endsAt.getTime() !== proposal.originalEndsAt.getTime()) {
        await tx.update(instructorCalendarProposals).set({
          status: "expired",
          resolvedAt: now,
          version: sql`${instructorCalendarProposals.version} + 1`,
          updatedAt: now,
        }).where(eq(instructorCalendarProposals.id, proposal.id));
        return { error: "The original lesson changed; this proposal is no longer valid", status: 409 } as const;
      }

      if (decision === "accept") {
        const [lessonConflict] = await tx.select({ id: lessons.id }).from(lessons).where(and(
          eq(lessons.organizationId, context.organizationId),
          eq(lessons.instructorId, proposal.instructorId),
          ne(lessons.id, proposal.lessonId),
          isNull(lessons.deletedAt),
          ne(lessons.status, "cancelled"),
          ne(lessons.status, "no_show"),
          lt(lessons.startsAt, proposal.proposedEndsAt),
          gt(lessons.endsAt, proposal.proposedStartsAt),
        )).limit(1);
        if (lessonConflict) return { error: "The proposed time is no longer available", status: 409 } as const;

        const [proposalConflict] = await tx.select({ id: instructorCalendarProposals.id })
          .from(instructorCalendarProposals).where(and(
            eq(instructorCalendarProposals.organizationId, context.organizationId),
            eq(instructorCalendarProposals.instructorId, proposal.instructorId),
            eq(instructorCalendarProposals.status, "pending"),
            gt(instructorCalendarProposals.expiresAt, now),
            ne(instructorCalendarProposals.id, proposal.id),
            lt(instructorCalendarProposals.proposedStartsAt, proposal.proposedEndsAt),
            gt(instructorCalendarProposals.proposedEndsAt, proposal.proposedStartsAt),
          )).limit(1);
        if (proposalConflict) return { error: "The proposed time is reserved by another pending change", status: 409 } as const;

        await tx.update(lessons).set({
          startsAt: proposal.proposedStartsAt,
          endsAt: proposal.proposedEndsAt,
          updatedAt: now,
        }).where(and(
          eq(lessons.id, proposal.lessonId),
          eq(lessons.organizationId, context.organizationId),
        ));
        await enqueueLessonCalendarSync({
          organizationId: context.organizationId,
          instructorId: proposal.instructorId,
          lessonId: proposal.lessonId,
          desiredAction: "upsert",
        }, tx);
      }

      const nextStatus = decision === "accept" ? "accepted" : "rejected";
      const [updated] = await tx.update(instructorCalendarProposals).set({
        status: nextStatus,
        resolvedByUserId: context.userId,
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
    });

    if ("error" in result && typeof result.error === "string" && typeof result.status === "number") {
      return error(result.error, result.status);
    }
    return NextResponse.json(result, { headers });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "PROPOSAL_CHANGED_CONCURRENTLY") {
      return error("Proposal changed concurrently; reload and try again", 409);
    }
    console.error("Instructor calendar proposal decision failed", cause);
    return error("Unable to update proposal", 500);
  }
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
  const instructorId = context.instructorId;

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
      eq(instructorCalendarProposals.instructorId, instructorId),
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
      eq(instructorCalendarProposals.instructorId, instructorId),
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
