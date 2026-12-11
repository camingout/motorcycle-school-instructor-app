import { NextResponse } from "next/server";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { instructorSchoolAssignments, organizations, schools } from "@/lib/db/schema";
import { requireOrganizationContext } from "@/lib/organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

/** Lists the schools visible to the current organization member.
 * Owners/admins can switch across all branches. Instructors only receive
 * active schools explicitly assigned to their instructor profile; legacy
 * profiles without assignments are limited to the active main school.
 */
export async function GET() {
  const context = await requireOrganizationContext();
  if (!context) return error("Organization membership required", 403);

  const db = getDb();
  let visibleSchoolIds: string[] | null = null;
  const canManageSchools = context.role === "owner" || context.role === "admin";
  if (!canManageSchools) {
    if (context.role !== "instructor" || !context.instructorId) {
      return error("Active instructor profile required", 403);
    }
    const assignments = await db.select({ schoolId: instructorSchoolAssignments.schoolId })
      .from(instructorSchoolAssignments).where(and(
        eq(instructorSchoolAssignments.organizationId, context.organizationId),
        eq(instructorSchoolAssignments.instructorId, context.instructorId),
      ));
    visibleSchoolIds = assignments.length
      ? assignments.map(item => item.schoolId)
      : (await db.select({ id: schools.id }).from(schools).where(and(
          eq(schools.organizationId, context.organizationId),
          eq(schools.isMain, true), eq(schools.isActive, true),
        )).limit(1)).map(item => item.id);
  }

  const conditions = [eq(schools.organizationId, context.organizationId)];
  if (visibleSchoolIds) {
    if (visibleSchoolIds.length === 0) {
      return NextResponse.json({ organizationName: context.organizationName, canManageSchools: false, schools: [] }, { headers });
    }
    conditions.push(inArray(schools.id, visibleSchoolIds) as never, eq(schools.isActive, true) as never);
  }
  const rows = await db.select({
    id: schools.id, name: schools.name, color: schools.color,
    isActive: schools.isActive, isMain: schools.isMain, createdAt: schools.createdAt,
  }).from(schools).where(and(...conditions))
    .orderBy(desc(schools.isMain), asc(schools.createdAt), asc(schools.id));

  return NextResponse.json({
    organizationName: context.organizationName,
    canManageSchools,
    schools: rows.map(school => ({ ...school, kind: school.isMain ? "main" : "branch" })),
  }, { headers });
}

/** Updates the main school's optional display subname without renaming the organization. */
export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  let body: unknown;
  try { body = await request.json(); }
  catch { return error("Invalid JSON body", 400); }
  const subname = typeof body === "object" && body !== null && "subname" in body
    ? (body as { subname?: unknown }).subname
    : "";
  if (typeof subname !== "string" || subname.trim().length > 100) {
    return error("Підназва головної школи має містити не більше 100 символів.", 400);
  }

  const db = getDb();
  const [organization] = await db.select({ name: organizations.name }).from(organizations)
    .where(eq(organizations.id, context.organizationId)).limit(1);
  if (!organization) return error("Organization not found", 404);
  const [mainSchool] = await db.select({ id: schools.id }).from(schools)
    .where(and(eq(schools.organizationId, context.organizationId), eq(schools.isMain, true))).limit(1);
  if (!mainSchool) return error("Main school not found", 404);

  const name = subname.trim() ? `${organization.name} — ${subname.trim()}` : organization.name;
  const [updated] = await db.update(schools).set({ name, updatedAt: new Date() })
    .where(and(eq(schools.id, mainSchool.id), eq(schools.organizationId, context.organizationId)))
    .returning({ id: schools.id, name: schools.name, color: schools.color, isActive: schools.isActive });
  return NextResponse.json({ school: { ...updated, kind: "main" } }, { headers });
}

/** Creates a branch using a short subname; the organization name stays canonical. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  let body: unknown;
  try { body = await request.json(); }
  catch { return error("Invalid JSON body", 400); }

  const subname = typeof body === "object" && body !== null && "subname" in body
    ? (body as { subname?: unknown }).subname
    : null;
  if (typeof subname !== "string" || !subname.trim() || subname.trim().length > 100) {
    return error("Назва філії має містити від 1 до 100 символів.", 400);
  }

  const db = getDb();
  const [organization] = await db.select({ name: organizations.name }).from(organizations)
    .where(eq(organizations.id, context.organizationId)).limit(1);
  if (!organization) return error("Organization not found", 404);

  const fullName = `${organization.name} — ${subname.trim()}`;
  try {
    const school = await db.transaction(async (tx) => {
      // Serialize branch creation per organization so concurrent requests cannot
      // bootstrap more than one main school for a legacy organization.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${context.organizationId + ":schools"}))`);
      const existingMain = await tx.select({ id: schools.id }).from(schools).where(and(
        eq(schools.organizationId, context.organizationId), eq(schools.isMain, true),
      )).limit(1);
      if (existingMain.length === 0) {
        const [oldestSchool] = await tx.select({ id: schools.id }).from(schools)
          .where(eq(schools.organizationId, context.organizationId))
          .orderBy(desc(schools.isActive), asc(schools.createdAt), asc(schools.id)).limit(1);
        if (oldestSchool) {
          await tx.update(schools).set({ isMain: true, updatedAt: new Date() }).where(and(
            eq(schools.id, oldestSchool.id), eq(schools.organizationId, context.organizationId),
          ));
        } else {
          await tx.insert(schools).values({
            organizationId: context.organizationId,
            name: organization.name,
            color: "#64748B",
            isActive: true,
            isMain: true,
          });
        }
      }
      const [created] = await tx.insert(schools).values({
        organizationId: context.organizationId,
        name: fullName,
        color: "#64748B",
        isActive: true,
        isMain: false,
      }).returning({
        id: schools.id,
        name: schools.name,
        color: schools.color,
        isActive: schools.isActive,
        createdAt: schools.createdAt,
      });
      return created;
    });
    return NextResponse.json({ school: { ...school, kind: "branch" } }, { status: 201, headers });
  } catch (cause) {
    console.error("[organization-schools] branch creation failed", cause);
    return error("Філія з такою назвою вже існує або її не вдалося створити.", 409);
  }
}
