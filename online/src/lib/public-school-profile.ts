import "server-only";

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

export type PublicSchoolProfile = {
  school: {
    name: string;
    description: string | null;
    phone: string | null;
    contactName: string | null;
    instagram: string | null;
    privacyPolicyUrl: string | null;
    accentColor: string;
    theme: string;
    bookingEnabled: boolean;
    bookingHeaderEnabled: boolean;
    bookingInlineEnabled: boolean;
  };
  locations: { id: string; name: string; address: string | null; isMain: boolean }[];
  lessons: { id: string; name: string; description: string | null; durationMinutes: number; priceAmount: string | null; currency: string; schoolIds: string[] }[];
  courses: { id: string; name: string; description: string | null; totalLessons: number; durationMinutes: number; priceAmount: string | null; currency: string; schoolIds: string[] }[];
  instructors: { id: string; name: string; instagram: string | null; schoolIds: string[] }[];
};

const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/;

export async function getPublicSchoolProfile(slug: string): Promise<PublicSchoolProfile | null> {
  if (!SLUG.test(slug)) return null;
  const db = getDb();
  const [organization] = await db.select({
    id: organizations.id,
    name: organizations.name,
    description: organizations.publicDescription,
    phone: organizations.publicPhone,
    contactName: organizations.publicContactName,
    instagram: organizations.publicInstagram,
    privacyPolicyUrl: organizations.publicPrivacyPolicyUrl,
    accentColor: organizations.publicAccentColor,
    theme: organizations.publicTheme,
    bookingEnabled: organizations.publicBookingEnabled,
    bookingHeaderEnabled: organizations.publicBookingHeaderEnabled,
    bookingInlineEnabled: organizations.publicBookingInlineEnabled,
  }).from(organizations).where(and(
    eq(organizations.publicSlug, slug),
    eq(organizations.publicPagePublished, true),
    isNull(organizations.deletedAt),
    eq(organizations.organizationType, "school"),
  )).limit(1);
  if (!organization) return null;

  const [locations, lessonRows, courseRows, instructorRows] = await Promise.all([
    db.select({
      id: schools.id,
      name: schools.name,
      address: schools.address,
      isMain: schools.isMain,
    }).from(schools).where(and(
      eq(schools.organizationId, organization.id),
      eq(schools.isActive, true),
    )).orderBy(asc(schools.isMain), asc(schools.name)),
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
      durationMinutes: courseTemplates.durationMinutes,
      priceAmount: courseTemplates.priceAmount,
      currency: courseTemplates.currency,
      schoolId: courseTemplateSchoolAvailability.schoolId,
    }).from(courseTemplates)
      .innerJoin(courseTemplateSchoolAvailability, and(
        eq(courseTemplateSchoolAvailability.organizationId, courseTemplates.organizationId),
        eq(courseTemplateSchoolAvailability.courseTemplateId, courseTemplates.id),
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
      name: instructors.publicName,
      instagram: instructors.publicInstagram,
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
        eq(instructors.publicBookingEnabled, true),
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

  const groupedInstructors = new Map<string, { id: string; name: string; instagram: string | null; schoolIds: string[] }>();
  for (const row of instructorRows) {
    const name = row.name?.trim();
    // Only explicitly configured public names are exposed; never fall back to
    // displayName because legacy records may contain an email address.
    if (!name || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)) continue;
    const current = groupedInstructors.get(row.id);
    if (current) current.schoolIds.push(row.schoolId);
    else groupedInstructors.set(row.id, { id: row.id, name, instagram: row.instagram, schoolIds: [row.schoolId] });
  }

  return {
    school: {
      name: organization.name,
      description: organization.description,
      phone: organization.phone,
      contactName: organization.contactName,
      instagram: organization.instagram,
      privacyPolicyUrl: organization.privacyPolicyUrl,
      accentColor: organization.accentColor,
      theme: organization.theme,
      bookingEnabled: organization.bookingEnabled,
      bookingHeaderEnabled: organization.bookingHeaderEnabled,
      bookingInlineEnabled: organization.bookingInlineEnabled,
    },
    locations,
    lessons: groupByItem(lessonRows),
    courses: groupByItem(courseRows),
    instructors: Array.from(groupedInstructors.values()),
  };
}
