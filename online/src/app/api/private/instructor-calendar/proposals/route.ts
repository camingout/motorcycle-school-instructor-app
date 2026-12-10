import { and, asc, eq, gt, gte, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  instructorCalendarProposals,
  instructors,
  lessons,
  students,
} from "@/lib/db/schema";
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
function validDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
async function expirePendingProposals(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  organizationId: string,
  instructorId: string | null,
  now: Date,
) {
  const conditions = [
    eq(instructorCalendarProposals.organizationId, organizationId),
    eq(instructorCalendarProposals.status, "pending"),
    lte(instructorCalendarProposals.expiresAt, now),
  ];
  if (instructorId) conditions.push(eq(instructorCalendarProposals.instructorId, instructorId) as never);
  await tx.update(instructorCalendarProposals).set({
    status: "expired",
    resolvedAt: now,
    version: sql`${instructorCalendarProposals.version} + 1`,
    updatedAt: now,
  }).where(and(...conditions));
}

export async function GET() {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const db = getDb();
  const now = new Date();
  await db.update(instructorCalendarProposals).set({
    status: "expired",
    resolvedAt: now,
    version: sql`${instructorCalendarProposals.version} + 1`,
    updatedAt: now,
  }).where(and(
    eq(instructorCalendarProposals.organizationId, context.organizationId),
    eq(instructorCalendarProposals.status, "pending"),
    lte(instructorCalendarProposals.expiresAt, now),
  ));

  const proposals = await db.select({
    id: instructorCalendarProposals.id,
    instructorId: instructorCalendarProposals.instructorId,
    instructorName: instructors.displayName,
    lessonId: instructorCalendarProposals.lessonId,
    studentName: students.fullName,
    originalStartsAt: instructorCalendarProposals.originalStartsAt,
    originalEndsAt: instructorCalendarProposals.originalEndsAt,
    proposedStartsAt: instructorCalendarProposals.proposedStartsAt,
    proposedEndsAt: instructorCalendarProposals.proposedEndsAt,
    expiresAt: instructorCalendarProposals.expiresAt,
    version: instructorCalendarProposals.version,
    createdAt: instructorCalendarProposals.createdAt,
  }).from(instructorCalendarProposals)
    .innerJoin(lessons, and(
      eq(lessons.id, instructorCalendarProposals.lessonId),
      eq(lessons.organizationId, instructorCalendarProposals.organizationId),
    ))
    .innerJoin(students, and(
      eq(students.id, lessons.studentId),
      eq(students.organizationId, lessons.organizationId),
    ))
    .innerJoin(instructors, and(
      eq(instructors.id, instructorCalendarProposals.instructorId),
      eq(instructors.organizationId, instructorCalendarProposals.organizationId),
    ))
    .where(and(
      eq(instructorCalendarProposals.organizationId, context.organizationId),
      eq(instructorCalendarProposals.status, "pending"),
      gt(instructorCalendarProposals.expiresAt, now),
    ))
    .orderBy(asc(instructorCalendarProposals.proposedStartsAt));

  return NextResponse.json({ proposals }, { headers });
}

export async function POST(request: Request) {
  if (!(request.headers.get("authorization")?.startsWith("Bearer ") ?? false)) {
    return error("Mobile instructor session required", 401);
  }
  const context = await getRequestOrganizationContext(request);
  if (!context) return error("Unauthorized or organization not selected", 401);
  if (!context.instructorId) return error("Active instructor profile required", 403);

  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const record = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  const lessonId = record.lessonId;
  const proposedStartsAtValue = record.proposedStartsAt;
  const proposedEndsAtValue = record.proposedEndsAt;
  if (typeof lessonId !== "string" || !UUID.test(lessonId) ||
      !validDate(proposedStartsAtValue) || !validDate(proposedEndsAtValue)) {
    return error("Invalid proposal data", 400);
  }

  const proposedStartsAt = new Date(proposedStartsAtValue);
  const proposedEndsAt = new Date(proposedEndsAtValue);
  const now = new Date();
  if (proposedStartsAt <= now || proposedEndsAt <= proposedStartsAt) {
    return error("The proposed time must be a future interval", 400);
  }

  const db = getDb();
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${context.organizationId + ":" + context.instructorId}))`);
      await expirePendingProposals(tx, context.organizationId, context.instructorId, now);

      const [lesson] = await tx.select({
        id: lessons.id,
        startsAt: lessons.startsAt,
        endsAt: lessons.endsAt,
        status: lessons.status,
      }).from(lessons).where(and(
        eq(lessons.id, lessonId),
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.instructorId, context.instructorId),
        isNull(lessons.deletedAt),
      )).limit(1);
      if (!lesson) return { error: "Lesson not found in this school", status: 404 } as const;
      if (lesson.status === "cancelled" || lesson.status === "no_show") {
        return { error: "This lesson cannot be rescheduled", status: 409 } as const;
      }
      if (proposedEndsAt.getTime() - proposedStartsAt.getTime() !== lesson.endsAt.getTime() - lesson.startsAt.getTime()) {
        return { error: "The proposed interval must keep the lesson duration", status: 400 } as const;
      }
      if (proposedStartsAt.getTime() === lesson.startsAt.getTime()) {
        return { error: "The proposed time matches the current time", status: 400 } as const;
      }

      const [existingProposal] = await tx.select({ id: instructorCalendarProposals.id })
        .from(instructorCalendarProposals).where(and(
          eq(instructorCalendarProposals.organizationId, context.organizationId),
          eq(instructorCalendarProposals.lessonId, lessonId),
          eq(instructorCalendarProposals.status, "pending"),
          gt(instructorCalendarProposals.expiresAt, now),
        )).limit(1);
      if (existingProposal) return { error: "A pending proposal already exists for this lesson", status: 409 } as const;

      const [lessonConflict] = await tx.select({ id: lessons.id }).from(lessons).where(and(
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.instructorId, context.instructorId),
        ne(lessons.id, lessonId),
        isNull(lessons.deletedAt),
        ne(lessons.status, "cancelled"),
        ne(lessons.status, "no_show"),
        lt(lessons.startsAt, proposedEndsAt),
        gt(lessons.endsAt, proposedStartsAt),
      )).limit(1);
      if (lessonConflict) return { error: "The proposed time conflicts with another lesson in this school", status: 409 } as const;

      const [proposalConflict] = await tx.select({ id: instructorCalendarProposals.id })
        .from(instructorCalendarProposals).where(and(
          eq(instructorCalendarProposals.organizationId, context.organizationId),
          eq(instructorCalendarProposals.instructorId, context.instructorId),
          eq(instructorCalendarProposals.status, "pending"),
          gt(instructorCalendarProposals.expiresAt, now),
          ne(instructorCalendarProposals.lessonId, lessonId),
          lt(instructorCalendarProposals.proposedStartsAt, proposedEndsAt),
          gt(instructorCalendarProposals.proposedEndsAt, proposedStartsAt),
        )).limit(1);
      if (proposalConflict) return { error: "The proposed time is already reserved", status: 409 } as const;

      const expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);
      const [proposal] = await tx.insert(instructorCalendarProposals).values({
        organizationId: context.organizationId,
        instructorId: context.instructorId,
        lessonId,
        createdByUserId: context.userId,
        originalStartsAt: lesson.startsAt,
        originalEndsAt: lesson.endsAt,
        proposedStartsAt,
        proposedEndsAt,
        status: "pending",
        expiresAt,
        version: 1,
      }).returning({
        id: instructorCalendarProposals.id,
        status: instructorCalendarProposals.status,
        expiresAt: instructorCalendarProposals.expiresAt,
        version: instructorCalendarProposals.version,
      });
      return { proposal };
    });

    if ("error" in result && typeof result.error === "string") return error(result.error, result.status);
    return NextResponse.json(result, { status: 201, headers });
  } catch (cause) {
    const code = typeof cause === "object" && cause !== null && "code" in cause
      ? String((cause as { code: unknown }).code)
      : "";
    if (code === "23505") return error("A pending proposal already exists for this lesson", 409);
    console.error("Instructor calendar proposal creation failed", cause);
    return error("Unable to create calendar proposal", 500);
  }
}
