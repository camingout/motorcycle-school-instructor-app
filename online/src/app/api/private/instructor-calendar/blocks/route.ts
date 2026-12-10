import { and, eq, gt, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { instructorCalendarProposals, instructors } from "@/lib/db/schema";
import { requireOrganizationContext } from "@/lib/organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

/**
 * Returns anonymous busy intervals only. It intentionally omits proposal IDs,
 * instructor names, students, source organizations and reasons.
 */
export async function GET(request: Request) {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const url = new URL(request.url);
  const instructorId = url.searchParams.get("instructorId");
  if (instructorId && !UUID.test(instructorId)) return error("Invalid instructor", 400);
  if (instructorId) {
    const [instructor] = await getDb().select({ id: instructors.id }).from(instructors).where(and(
      eq(instructors.id, instructorId),
      eq(instructors.organizationId, context.organizationId),
      eq(instructors.isActive, true),
    )).limit(1);
    if (!instructor) return error("Instructor not found", 404);
  }

  const now = new Date();
  const conditions = [
    eq(instructorCalendarProposals.organizationId, context.organizationId),
    eq(instructorCalendarProposals.status, "pending"),
    gt(instructorCalendarProposals.expiresAt, now),
  ];
  if (instructorId) conditions.push(eq(instructorCalendarProposals.instructorId, instructorId) as never);

  const busySlots = await getDb().select({
    startsAt: instructorCalendarProposals.proposedStartsAt,
    endsAt: instructorCalendarProposals.proposedEndsAt,
    expiresAt: instructorCalendarProposals.expiresAt,
  }).from(instructorCalendarProposals).where(and(...conditions));

  return NextResponse.json({ busySlots, serverTime: now.toISOString() }, { headers });
}
