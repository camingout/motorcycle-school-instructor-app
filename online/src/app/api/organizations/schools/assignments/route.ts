import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructorSchoolAssignments, instructors, schools } from "@/lib/db/schema";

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

export async function GET() {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  const db = getDb();
  const [instructorRows, schoolRows, assignmentRows] = await Promise.all([
    db.select({ id: instructors.id, name: instructors.displayName })
      .from(instructors).where(and(
        eq(instructors.organizationId, context.organizationId),
        eq(instructors.isActive, true),
      )),
    db.select({ id: schools.id, name: schools.name, isMain: schools.isMain, isActive: schools.isActive })
      .from(schools).where(eq(schools.organizationId, context.organizationId)),
    db.select({ instructorId: instructorSchoolAssignments.instructorId, schoolId: instructorSchoolAssignments.schoolId })
      .from(instructorSchoolAssignments).where(eq(instructorSchoolAssignments.organizationId, context.organizationId)),
  ]);
  return NextResponse.json({ instructors: instructorRows, schools: schoolRows, assignments: assignmentRows }, { headers });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);
  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const record = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  const instructorId = record.instructorId;
  const schoolIds = record.schoolIds;
  if (typeof instructorId !== "string" || !UUID.test(instructorId) ||
      !Array.isArray(schoolIds) || schoolIds.length < 1 || schoolIds.length > 100 ||
      schoolIds.some((id) => typeof id !== "string" || !UUID.test(id)) ||
      new Set(schoolIds).size !== schoolIds.length) {
    return error("Виберіть інструктора та принаймні одну школу/філію.", 400);
  }

  const validatedInstructorId = instructorId as string;
  const selectedSchoolIds = schoolIds as string[];
  const db = getDb();
  const result = await db.transaction(async (tx) => {
    const [instructor] = await tx.select({ id: instructors.id }).from(instructors).where(and(
      eq(instructors.id, validatedInstructorId),
      eq(instructors.organizationId, context.organizationId),
      eq(instructors.isActive, true),
    )).limit(1);
    if (!instructor) return { error: "Активного інструктора не знайдено в цій організації.", status: 404 } as const;

    const selectedSchools = await tx.select({ id: schools.id }).from(schools).where(and(
      eq(schools.organizationId, context.organizationId),
      eq(schools.isActive, true),
      inArray(schools.id, selectedSchoolIds),
    ));
    if (selectedSchools.length !== selectedSchoolIds.length) {
      return { error: "Одна або декілька вибраних шкіл неактивні чи не належать цій організації.", status: 400 } as const;
    }

    await tx.delete(instructorSchoolAssignments).where(and(
      eq(instructorSchoolAssignments.organizationId, context.organizationId),
      eq(instructorSchoolAssignments.instructorId, validatedInstructorId),
    ));
    await tx.insert(instructorSchoolAssignments).values(selectedSchoolIds.map((schoolId) => ({
      organizationId: context.organizationId,
      instructorId: validatedInstructorId,
      schoolId,
    })));
    return { saved: true as const };
  });
  if ("error" in result && typeof result.error === "string") return error(result.error, typeof result.status === "number" ? result.status : 400);
  return NextResponse.json({ saved: true }, { headers });
}
