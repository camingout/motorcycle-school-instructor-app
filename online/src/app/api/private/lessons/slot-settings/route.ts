import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { organizationWeeklySchedules, weeklySchedules, schools } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getDb();
  const schoolId = new URL(request.url).searchParams.get("schoolId");
  if (schoolId) {
    const [visibleSchool] = await db.select({ id: schools.id }).from(schools).where(and(
      eq(schools.id, schoolId), eq(schools.organizationId, context.organizationId), eq(schools.isActive, true),
    )).limit(1);
    if (!visibleSchool) return NextResponse.json({ error: "School not found" }, { status: 404 });
  }
  const [school] = await db.select({ slotStepMinutes: organizationWeeklySchedules.slotStepMinutes })
    .from(organizationWeeklySchedules)
    .where(and(
      eq(organizationWeeklySchedules.organizationId, context.organizationId),
      schoolId ? eq(organizationWeeklySchedules.schoolId, schoolId) : eq(organizationWeeklySchedules.schoolId, null as never),
      eq(organizationWeeklySchedules.isActive, true),
    ))
    .orderBy(desc(organizationWeeklySchedules.effectiveFrom)).limit(1);
  const [instructor] = context.instructorId ? await db.select({ slotStepMinutes: weeklySchedules.slotStepMinutes })
    .from(weeklySchedules)
    .where(and(
      eq(weeklySchedules.organizationId, context.organizationId),
      eq(weeklySchedules.instructorId, context.instructorId),
      eq(weeklySchedules.isActive, true),
    ))
    .orderBy(desc(weeklySchedules.effectiveFrom)).limit(1) : [];
  const schoolStep = school?.slotStepMinutes ?? 0;
  const instructorStep = instructor?.slotStepMinutes ?? 0;
  const configured = [schoolStep, instructorStep].filter(value => value > 0);
  return NextResponse.json({
    organizationId: context.organizationId,
    instructorId: context.instructorId,
    schoolStepMinutes: schoolStep,
    instructorStepMinutes: instructorStep,
    effectiveStepMinutes: configured.length ? Math.max(...configured) : 0,
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}
