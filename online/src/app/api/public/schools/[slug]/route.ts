import { NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  courseTemplateSchoolAvailability,
  courseTemplates,
  instructorSchoolAssignments,
  instructors,
  lessonTypeSchoolAvailability,
  lessonTypes,
  organizations,
  schools,
} from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" };
const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/;

function notFound(reason: string) {
  console.warn("[public-school] profile lookup returned 404", { reason });
  return NextResponse.json({ error: "School profile not found" }, { status: 404, headers });
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG.test(slug)) return notFound("invalid_slug");

  const db = getDb();
  const [organization] = await db.select({
    id: organizations.id,
    name: organizations.name,
    description: organizations.publicDescription,
    phone: organizations.publicPhone,
    email: organizations.publicEmail,
    privacyPolicyUrl: organizations.publicPrivacyPolicyUrl,
    accentColor: organizations.publicAccentColor,
    theme: organizations.publicTheme,
  }).from(organizations).where(and(
    eq(organizations.publicSlug, slug),
    eq(organizations.publicBookingEnabled, true),
    isNull(organizations.deletedAt),
    eq(organizations.organizationType, "school"),
  )).limit(1);

  if (!organization || !organization.privacyPolicyUrl) return notFound(!organization ? "organization_not_found_or_not_published" : "privacy_policy_missing");

  const locations = await db.select({
    id: schools.id,
    name: schools.name,
    address: schools.address,
    isMain: schools.isMain,
  }).from(schools).where(and(
    eq(schools.organizationId, organization.id),
    eq(schools.isActive, true),
  )).orderBy(asc(schools.isMain), asc(schools.name));

  if (!locations.length) return notFound("no_active_locations");

  const [lessonRows, courseRows, instructorRows] = await Promise.all([
    db.select({
      id: lessonTypes.id,
      name: lessonTypes.name,
      description: lessonTypes.description,
      durationMinutes: lessonTypes.defaultDurationMinutes,
      priceAmount: lessonTypes.priceAmount,
      currency: lessonTypes.currency,
      schoolId: lessonTypeSchoolAvailability.schoolId,
    }).from(lessonTypes)
      .innerJoin(lessonTypeSchoolAvailability, and(
        eq(lessonTypeSchoolAvailability.organizationId, lessonTypes.organizationId),
        eq(lessonTypeSchoolAvailability.lessonTypeId, lessonTypes.id),
      ))
      .innerJoin(schools, and(
        eq(schools.organizationId, lessonTypeSchoolAvailability.organizationId),
        eq(schools.id, lessonTypeSchoolAvailability.schoolId),
        eq(schools.isActive, true),
      ))
      .where(and(
        eq(lessonTypes.organizationId, organization.id),
        eq(lessonTypes.isActive, true),
        eq(lessonTypes.publicBookingEnabled, true),
      )).orderBy(asc(lessonTypes.name)),
    db.select({
      id: courseTemplates.id,
      name: courseTemplates.name,
      description: courseTemplates.description,
      totalLessons: courseTemplates.totalLessons,
      durationMinutes: lessonTypes.defaultDurationMinutes,
      priceAmount: courseTemplates.priceAmount,
      currency: courseTemplates.currency,
      schoolId: courseTemplateSchoolAvailability.schoolId,
    }).from(courseTemplates)
      .innerJoin(courseTemplateSchoolAvailability, and(
        eq(courseTemplateSchoolAvailability.organizationId, courseTemplates.organizationId),
        eq(courseTemplateSchoolAvailability.courseTemplateId, courseTemplates.id),
      ))
      .innerJoin(lessonTypes, and(
        eq(lessonTypes.organizationId, courseTemplates.organizationId),
        eq(lessonTypes.id, courseTemplates.lessonTypeId),
        eq(lessonTypes.isActive, true),
      ))
      .innerJoin(lessonTypeSchoolAvailability, and(
        eq(lessonTypeSchoolAvailability.organizationId, lessonTypes.organizationId),
        eq(lessonTypeSchoolAvailability.lessonTypeId, lessonTypes.id),
        eq(lessonTypeSchoolAvailability.schoolId, courseTemplateSchoolAvailability.schoolId),
      ))
      .innerJoin(schools, and(
        eq(schools.organizationId, courseTemplateSchoolAvailability.organizationId),
        eq(schools.id, courseTemplateSchoolAvailability.schoolId),
        eq(schools.isActive, true),
      ))
      .where(and(
        eq(courseTemplates.organizationId, organization.id),
        eq(courseTemplates.isActive, true),
        eq(courseTemplates.publicBookingEnabled, true),
      )).orderBy(asc(courseTemplates.name)),
    db.select({
      id: instructors.id,
      name: instructors.displayName,
      schoolId: instructorSchoolAssignments.schoolId,
    }).from(instructors)
      .innerJoin(instructorSchoolAssignments, and(
        eq(instructorSchoolAssignments.organizationId, instructors.organizationId),
        eq(instructorSchoolAssignments.instructorId, instructors.id),
      ))
      .innerJoin(schools, and(
        eq(schools.organizationId, instructorSchoolAssignments.organizationId),
        eq(schools.id, instructorSchoolAssignments.schoolId),
        eq(schools.isActive, true),
      ))
      .where(and(
        eq(instructors.organizationId, organization.id),
        eq(instructors.isActive, true),
      )).orderBy(asc(instructors.displayName)),
  ]);

  const groupByItem = <T extends { id: string; schoolId: string }>(rows: T[]) => {
    const grouped = new Map<string, T & { schoolIds: string[] }>();
    for (const row of rows) {
      const current = grouped.get(row.id);
      if (current) current.schoolIds.push(row.schoolId);
      else grouped.set(row.id, { ...row, schoolIds: [row.schoolId] });
    }
    return Array.from(grouped.values()).map(({ schoolId: _schoolId, ...item }) => item);
  };

  const groupedInstructors = new Map<string, { id: string; name: string; schoolIds: string[] }>();
  for (const row of instructorRows) {
    const current = groupedInstructors.get(row.id);
    if (current) current.schoolIds.push(row.schoolId);
    else groupedInstructors.set(row.id, { id: row.id, name: row.name, schoolIds: [row.schoolId] });
  }

  return NextResponse.json({
    school: {
      name: organization.name,
      description: organization.description,
      phone: organization.phone,
      email: organization.email,
      privacyPolicyUrl: organization.privacyPolicyUrl,
      accentColor: organization.accentColor,
      theme: organization.theme,
    },
    locations,
    lessons: groupByItem(lessonRows),
    courses: groupByItem(courseRows),
    instructors: Array.from(groupedInstructors.values()),
  }, { headers });
}
