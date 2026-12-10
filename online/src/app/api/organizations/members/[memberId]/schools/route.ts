import { and, asc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructorSchoolAssignments, instructors, organizationMembers, schools } from "@/lib/db/schema";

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

async function resolveInstructor(organizationId: string, memberId: string) {
  const db = getDb();
  const [member] = await db.select({
    userId: organizationMembers.userId,
    role: organizationMembers.role,
    status: organizationMembers.status,
  }).from(organizationMembers).where(and(
    eq(organizationMembers.id, memberId),
    eq(organizationMembers.organizationId, organizationId),
  )).limit(1);
  if (!member || member.role !== "instructor" || member.status !== "active") return null;
  const [instructor] = await db.select({ id: instructors.id }).from(instructors).where(and(
    eq(instructors.organizationId, organizationId),
    eq(instructors.userId, member.userId),
    eq(instructors.isActive, true),
  )).limit(1);
  return instructor ?? null;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ memberId: string }> },
) {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  const { memberId } = await params;
  if (!UUID.test(memberId)) return error("Invalid member", 400);
  const instructor = await resolveInstructor(context.organizationId, memberId);
  if (!instructor) return error("Active instructor not found", 404);

  const db = getDb();
  const [available, assigned] = await Promise.all([
    db.select({ id: schools.id, name: schools.name }).from(schools).where(and(
      eq(schools.organizationId, context.organizationId),
      eq(schools.isActive, true),
    )).orderBy(asc(schools.name)),
    db.select({ schoolId: instructorSchoolAssignments.schoolId }).from(instructorSchoolAssignments).where(and(
      eq(instructorSchoolAssignments.organizationId, context.organizationId),
      eq(instructorSchoolAssignments.instructorId, instructor.id),
    )),
  ]);
  const assignedIds = new Set(assigned.map((item) => item.schoolId));
  return NextResponse.json({
    schools: available.map((school) => ({ ...school, assigned: assignedIds.has(school.id) })),
  }, { headers });
}

export async function PUT(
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
  const schoolIds = typeof body === "object" && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>).schoolIds
    : null;
  if (!Array.isArray(schoolIds) || schoolIds.length > 100 ||
      schoolIds.some((id) => typeof id !== "string" || !UUID.test(id)) ||
      new Set(schoolIds).size !== schoolIds.length) {
    return error("Invalid school assignments", 400);
  }

  const instructor = await resolveInstructor(context.organizationId, memberId);
  if (!instructor) return error("Active instructor not found", 404);
  const db = getDb();
  const ids = schoolIds as string[];
  const available = ids.length === 0 ? [] : await db.select({ id: schools.id }).from(schools).where(and(
    eq(schools.organizationId, context.organizationId),
    eq(schools.isActive, true),
    inArray(schools.id, ids),
  ));
  if (available.length !== ids.length) return error("One or more schools are unavailable", 400);

  await db.transaction(async (tx) => {
    await tx.delete(instructorSchoolAssignments).where(and(
      eq(instructorSchoolAssignments.organizationId, context.organizationId),
      eq(instructorSchoolAssignments.instructorId, instructor.id),
    ));
    if (ids.length > 0) {
      await tx.insert(instructorSchoolAssignments).values(ids.map((schoolId) => ({
        organizationId: context.organizationId,
        instructorId: instructor.id,
        schoolId,
      })));
    }
  });

  return NextResponse.json({ updated: true, schoolIds: ids }, { headers });
}
