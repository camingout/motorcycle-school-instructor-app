import { NextResponse } from "next/server";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { instructorSchoolAssignments, organizations, schools, organizationWeeklySchedules, organizationScheduleIntervals, organizationScheduleOverrides, organizationScheduleOverrideIntervals } from "@/lib/db/schema";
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

      // New locations start with a copy of the organization showcase, then
      // operate independently. Never overwrite an existing school schedule.
      const activeSchools = await tx.select({ id: schools.id }).from(schools).where(and(
        eq(schools.organizationId, context.organizationId), eq(schools.isActive, true),
      ));
      const [showcaseSchedule] = await tx.select({
        id: organizationWeeklySchedules.id, name: organizationWeeklySchedules.name,
        timezone: organizationWeeklySchedules.timezone, slotStepMinutes: organizationWeeklySchedules.slotStepMinutes,
        effectiveFrom: organizationWeeklySchedules.effectiveFrom,
      }).from(organizationWeeklySchedules).where(and(
        eq(organizationWeeklySchedules.organizationId, context.organizationId),
        isNull(organizationWeeklySchedules.schoolId), eq(organizationWeeklySchedules.isActive, true),
      )).orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
      const showcaseOverrides = await tx.select({
        id: organizationScheduleOverrides.id, overrideDate: organizationScheduleOverrides.overrideDate,
        isWorkingDay: organizationScheduleOverrides.isWorkingDay, note: organizationScheduleOverrides.note,
      }).from(organizationScheduleOverrides).where(and(
        eq(organizationScheduleOverrides.organizationId, context.organizationId),
        isNull(organizationScheduleOverrides.schoolId),
      )).orderBy(asc(organizationScheduleOverrides.overrideDate));

      for (const activeSchool of activeSchools) {
        if (showcaseSchedule) {
          const [existingSchoolSchedule] = await tx.select({ id: organizationWeeklySchedules.id })
            .from(organizationWeeklySchedules).where(and(
              eq(organizationWeeklySchedules.organizationId, context.organizationId),
              eq(organizationWeeklySchedules.schoolId, activeSchool.id),
              eq(organizationWeeklySchedules.isActive, true),
            )).limit(1);
          if (!existingSchoolSchedule) {
            const [branchSchedule] = await tx.insert(organizationWeeklySchedules).values({
              organizationId: context.organizationId, schoolId: activeSchool.id,
              name: `Графік — ${activeSchool.id === created.id ? created.name : "головна школа"}`,
              timezone: showcaseSchedule.timezone, slotStepMinutes: showcaseSchedule.slotStepMinutes,
              isActive: true, effectiveFrom: showcaseSchedule.effectiveFrom,
            }).returning({ id: organizationWeeklySchedules.id });
            const sourceIntervals = await tx.select({
              dayOfWeek: organizationScheduleIntervals.dayOfWeek,
              intervalType: organizationScheduleIntervals.intervalType,
              startsAt: organizationScheduleIntervals.startsAt,
              endsAt: organizationScheduleIntervals.endsAt,
            }).from(organizationScheduleIntervals).where(and(
              eq(organizationScheduleIntervals.organizationId, context.organizationId),
              eq(organizationScheduleIntervals.weeklyScheduleId, showcaseSchedule.id),
            ));
            if (sourceIntervals.length) await tx.insert(organizationScheduleIntervals).values(sourceIntervals.map(item => ({
              organizationId: context.organizationId, weeklyScheduleId: branchSchedule.id, ...item,
            })));
          }
        }

        for (const sourceOverride of showcaseOverrides) {
          const [existingOverride] = await tx.select({ id: organizationScheduleOverrides.id })
            .from(organizationScheduleOverrides).where(and(
              eq(organizationScheduleOverrides.organizationId, context.organizationId),
              eq(organizationScheduleOverrides.schoolId, activeSchool.id),
              eq(organizationScheduleOverrides.overrideDate, sourceOverride.overrideDate),
            )).limit(1);
          if (existingOverride) continue;
          const [branchOverride] = await tx.insert(organizationScheduleOverrides).values({
            organizationId: context.organizationId, schoolId: activeSchool.id,
            overrideDate: sourceOverride.overrideDate, isWorkingDay: sourceOverride.isWorkingDay,
            note: sourceOverride.note,
          }).returning({ id: organizationScheduleOverrides.id });
          const sourceIntervals = await tx.select({
            intervalType: organizationScheduleOverrideIntervals.intervalType,
            startsAt: organizationScheduleOverrideIntervals.startsAt,
            endsAt: organizationScheduleOverrideIntervals.endsAt,
          }).from(organizationScheduleOverrideIntervals).where(and(
            eq(organizationScheduleOverrideIntervals.organizationId, context.organizationId),
            eq(organizationScheduleOverrideIntervals.scheduleOverrideId, sourceOverride.id),
          ));
          if (sourceIntervals.length) await tx.insert(organizationScheduleOverrideIntervals).values(sourceIntervals.map(item => ({
            organizationId: context.organizationId, scheduleOverrideId: branchOverride.id, ...item,
          })));
        }
      }
      return created;
    });
    return NextResponse.json({ school: { ...school, kind: "branch" } }, { status: 201, headers });
  } catch (cause) {
    console.error("[organization-schools] branch creation failed", cause);
    return error("Філія з такою назвою вже існує або її не вдалося створити.", 409);
  }
}


/** Deactivates a branch without deleting historical lessons or requests. */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  let body: unknown;
  try { body = await request.json(); }
  catch { return error("Invalid JSON body", 400); }
  const schoolId = typeof body === "object" && body !== null && "schoolId" in body
    ? (body as { schoolId?: unknown }).schoolId
    : null;
  if (typeof schoolId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolId)) {
    return error("Некоректний ідентифікатор філії.", 400);
  }

  const db = getDb();
  const [updated] = await db.update(schools).set({ isActive: false, updatedAt: new Date() })
    .where(and(
      eq(schools.id, schoolId),
      eq(schools.organizationId, context.organizationId),
      eq(schools.isMain, false),
      eq(schools.isActive, true),
    ))
    .returning({ id: schools.id, name: schools.name, color: schools.color, isActive: schools.isActive });

  if (!updated) return error("Філію не знайдено або її вже деактивовано. Головну школу деактивувати не можна.", 404);
  return NextResponse.json({ school: { ...updated, kind: "branch" } }, { headers });
}


/** Reactivates a previously deactivated branch without changing its history. */
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  let body: unknown;
  try { body = await request.json(); }
  catch { return error("Invalid JSON body", 400); }
  const schoolId = typeof body === "object" && body !== null && "schoolId" in body
    ? (body as { schoolId?: unknown }).schoolId
    : null;
  if (typeof schoolId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolId)) {
    return error("Некоректний ідентифікатор філії.", 400);
  }

  const db = getDb();
  const [updated] = await db.update(schools).set({ isActive: true, updatedAt: new Date() })
    .where(and(
      eq(schools.id, schoolId),
      eq(schools.organizationId, context.organizationId),
      eq(schools.isMain, false),
      eq(schools.isActive, false),
    ))
    .returning({ id: schools.id, name: schools.name, color: schools.color, isActive: schools.isActive });

  if (!updated) return error("Деактивовану філію не знайдено або її вже активовано.", 404);
  return NextResponse.json({ school: { ...updated, kind: "branch" } }, { headers });
}
