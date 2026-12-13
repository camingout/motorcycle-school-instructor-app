import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  char,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  organizationType: text("organization_type").notNull().default("school"),
  email: text("email"),
  phone: text("phone"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  // Public school profile and booking entry point. Disabled until an owner publishes it.
  publicSlug: text("public_slug"),
  publicBookingEnabled: boolean("public_booking_enabled").notNull().default(false),
  publicDescription: text("public_description"),
  publicPhone: text("public_phone"),
  publicEmail: text("public_email"),
  publicPrivacyPolicyUrl: text("public_privacy_policy_url"),
  publicAccentColor: text("public_accent_color").notNull().default("#2563eb"),
  publicTheme: text("public_theme").notNull().default("system"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  check("organizations_name_check", sql`length(trim(${t.name})) between 1 and 160`),
  check("organizations_organization_type_check", sql`${t.organizationType} in ('school', 'private_instructor', 'training_center', 'other')`),
  uniqueIndex("organizations_public_slug_unique_idx").on(t.publicSlug).where(sql`${t.publicSlug} is not null`),
  check("organizations_public_accent_color_check", sql`${t.publicAccentColor} ~ '^#[0-9A-Fa-f]{6}$'`),
  check("organizations_public_theme_check", sql`${t.publicTheme} in ('system', 'light', 'dark')`),
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  authProvider: text("auth_provider").notNull().default("google"),
  authSubject: text("auth_subject"),
  email: text("email").notNull(),
  fullName: text("full_name"),
  avatarUrl: text("avatar_url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("users_auth_provider_auth_subject_key").on(t.authProvider, t.authSubject),
  unique("users_email_key").on(t.email),
]);

export const organizationMembers = pgTable("organization_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  role: text("role").notNull(),
  status: text("status").notNull().default("active"),
  joinedAt: timestamp("joined_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_members_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "organization_members_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("organization_members_organization_id_user_id_key").on(t.organizationId, t.userId),
  index("idx_members_user").on(t.userId, t.status),
  check("organization_members_role_check", sql`${t.role} in ('owner', 'admin', 'instructor')`),
  check("organization_members_status_check", sql`${t.status} in ('invited', 'active', 'suspended', 'left')`),
]);

export const instructors = pgTable("instructors", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id"),
  displayName: text("display_name").notNull(),
  phone: text("phone"),
  email: text("email"),
  color: text("color"),
  isActive: boolean("is_active").notNull().default(true),
  publicBookingEnabled: boolean("public_booking_enabled").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "instructors_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "instructors_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("instructors_organization_id_user_id_key").on(t.organizationId, t.userId),
  unique("instructors_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_instructors_org_active").on(t.organizationId, t.isActive),
]);


export const googleCalendarConnections = pgTable("google_calendar_connections", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  authorizedByUserId: uuid("authorized_by_user_id").notNull(),
  provider: text("provider").notNull().default("google"),
  googleSubject: text("google_subject").notNull(),
  googleEmail: text("google_email").notNull(),
  refreshTokenCiphertext: text("refresh_token_ciphertext").notNull(),
  encryptionKeyVersion: text("encryption_key_version").notNull(),
  calendarId: text("calendar_id"),
  calendarSummary: text("calendar_summary"),
  status: text("status").notNull().default("active"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "google_calendar_connections_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "google_calendar_connections_authorized_by_user_id_fkey", columns: [t.authorizedByUserId], foreignColumns: [users.id] }),
  unique("google_calendar_connections_organization_id_id_key").on(t.organizationId, t.id),
  unique("gcal_conn_org_instructor_provider_key").on(t.organizationId, t.instructorId, t.provider),
  index("idx_google_calendar_connections_org_instructor_status").on(t.organizationId, t.instructorId, t.status),
  check("google_calendar_connections_provider_check", sql`${t.provider} = 'google'`),
  check("google_calendar_connections_status_check", sql`${t.status} in ('active', 'reauthorization_required', 'disconnected')`),
]);

export const organizationInvites = pgTable("organization_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  email: text("email").notNull(),
  role: text("role").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdByUserId: uuid("created_by_user_id"),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_invites_created_by_user_id_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "organization_invites_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("organization_invites_token_hash_key").on(t.tokenHash),
  check("organization_invites_role_check", sql`${t.role} in ('admin', 'instructor')`),
]);

export const students = pgTable("students", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  primaryInstructorId: uuid("primary_instructor_id"),
  createdByUserId: uuid("created_by_user_id"),
  createdByInstructorId: uuid("created_by_instructor_id"),
  createdByRole: text("created_by_role"),
  fullName: text("full_name").notNull(),
  phone: text("phone"),
  email: text("email"),
  telegram: text("telegram"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "students_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("students_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_students_org_name").on(t.organizationId, t.fullName),
  index("idx_students_org_phone").on(t.organizationId, t.phone),
  foreignKey({ name: "students_organization_id_primary_instructor_id_fkey", columns: [t.organizationId, t.primaryInstructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "students_created_by_user_id_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "students_organization_id_created_by_instructor_id_fkey", columns: [t.organizationId, t.createdByInstructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  check("students_created_by_role_check", sql`${t.createdByRole} is null or ${t.createdByRole} in ('admin', 'instructor')`),
  check("students_creator_metadata_check", sql`(${t.createdByRole} is null and ${t.createdByUserId} is null and ${t.createdByInstructorId} is null) or (${t.createdByRole} = 'admin' and ${t.createdByUserId} is not null and ${t.createdByInstructorId} is null) or (${t.createdByRole} = 'instructor' and ${t.createdByUserId} is not null and ${t.createdByInstructorId} is not null)`),
  check("students_status_check", sql`${t.status} in ('active', 'paused', 'completed', 'archived')`),
]);

/**
 * Physical school locations (the main location and its branches) inside an organization.
 * This table does not own students or course catalogs; those are organization-scoped.
 */
export const schools = pgTable("schools", {
  /** Stable identifier for this school/branch; referenced by assignments and lesson location data. */
  id: uuid("id").defaultRandom().primaryKey(),
  /** Tenant owner. Every school and branch belongs to exactly one organization. */
  organizationId: uuid("organization_id").notNull(),
  /** Display name, normally "<organization> — <branch subname>"; does not rename the organization. */
  name: text("name").notNull(),
  /** Public address displayed only when the school profile is published. */
  address: text("address"),
  /** UI-only branch color indicator (hex); never use as an identifier or authorization input. */
  color: text("color").notNull().default("#64748B"),
  /** Whether this location is available for new scheduling; historical references must be retained. */
  isActive: boolean("is_active").notNull().default(true),
  /** Marks the single canonical main location for this organization; at most one true row per organization. */
  isMain: boolean("is_main").notNull().default(false),
  /** Creation timestamp; used for audit/order and legacy bootstrap tie-breaking, not main-school identity. */
  createdAt: createdAt(),
  /** Last modification timestamp, including display name, color, active state, or main marker changes. */
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "schools_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("schools_organization_id_id_key").on(t.organizationId, t.id),
  unique("schools_organization_id_name_key").on(t.organizationId, t.name),
  uniqueIndex("schools_one_main_per_org_idx").on(t.organizationId).where(sql`${t.isMain} = true`),
]);

export const instructorSchoolAssignments = pgTable("instructor_school_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "instructor_school_assignments_org_instructor_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }).onDelete("cascade"),
  foreignKey({ name: "instructor_school_assignments_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("instructor_school_assignments_org_instructor_school_key").on(t.organizationId, t.instructorId, t.schoolId),
  index("idx_instructor_school_assignments_instructor").on(t.organizationId, t.instructorId),
]);

/** Instructor-specific presentation settings for a school's lessons. */
export const instructorSchoolPreferences = pgTable("instructor_school_preferences", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  color: text("color").notNull().default("#64748B"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "instructor_school_preferences_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "instructor_school_preferences_organization_id_school_id_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }),
  unique("instructor_school_preferences_org_instructor_school_key").on(t.organizationId, t.instructorId, t.schoolId),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
  check("instructor_school_preferences_color_check", sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
]);

export const lessonTypes = pgTable("lesson_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  defaultDurationMinutes: integer("default_duration_minutes"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  isActive: boolean("is_active").notNull().default(true),
  publicBookingEnabled: boolean("public_booking_enabled").notNull().default(false),
  courseLength: integer("course_length"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "lesson_types_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lesson_types_organization_id_id_key").on(t.organizationId, t.id),
  unique("lesson_types_organization_id_name_key").on(t.organizationId, t.name),
  check("lesson_types_default_duration_minutes_check", sql`${t.defaultDurationMinutes} > 0`),
  check("lesson_types_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lesson_types_course_length_check", sql`${t.courseLength} is null or ${t.courseLength} > 0`),
]);

export const courseTemplates = pgTable("course_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  lessonTypeId: uuid("lesson_type_id"),
  name: text("name").notNull(),
  totalLessons: integer("total_lessons").notNull(),
  description: text("description"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  isActive: boolean("is_active").notNull().default(true),
  publicBookingEnabled: boolean("public_booking_enabled").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "course_templates_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("course_templates_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "course_templates_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  check("course_templates_total_lessons_check", sql`${t.totalLessons} > 0`),
  check("course_templates_price_amount_check", sql`${t.priceAmount} >= 0`),
]);

/**
 * Explicit availability of an organization-owned one-off lesson type at a school/branch.
 * The lesson type remains canonical and shared by the organization; this join row only
 * controls whether the item is offered for new lessons at the selected physical school.
 * Historical lessons and student-course snapshots are not affected by deleting this row.
 */
export const lessonTypeSchoolAvailability = pgTable("lesson_type_school_availability", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  lessonTypeId: uuid("lesson_type_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "lesson_type_school_availability_org_type_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }).onDelete("cascade"),
  foreignKey({ name: "lesson_type_school_availability_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("lesson_type_school_availability_org_type_school_key").on(t.organizationId, t.lessonTypeId, t.schoolId),
  index("idx_lesson_type_school_availability_school").on(t.organizationId, t.schoolId),
]);

/**
 * Explicit availability of an organization-owned course template at a school/branch.
 * Course templates are not duplicated per branch; this table stores only availability.
 * Removing an association never deletes assigned student courses or lesson history.
 */
export const courseTemplateSchoolAvailability = pgTable("course_template_school_availability", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  courseTemplateId: uuid("course_template_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "course_template_school_availability_org_template_fkey", columns: [t.organizationId, t.courseTemplateId], foreignColumns: [courseTemplates.organizationId, courseTemplates.id] }).onDelete("cascade"),
  foreignKey({ name: "course_template_school_availability_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("course_template_school_availability_org_template_school_key").on(t.organizationId, t.courseTemplateId, t.schoolId),
  index("idx_course_template_school_availability_school").on(t.organizationId, t.schoolId),
]);

export const studentCourses = pgTable("student_courses", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  courseTemplateId: uuid("course_template_id"),
  nameSnapshot: text("name_snapshot").notNull(),
  totalLessons: integer("total_lessons").notNull(),
  completedLessons: integer("completed_lessons").notNull().default(0),
  status: text("status").notNull().default("active"),
  startedOn: date("started_on"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  paidLessons: integer("paid_lessons").notNull().default(0),
  isClosed: boolean("is_closed").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "student_courses_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("student_courses_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_courses_student_status").on(t.organizationId, t.studentId, t.status),
  foreignKey({ name: "student_courses_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "student_courses_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "student_courses_organization_id_course_template_id_fkey", columns: [t.organizationId, t.courseTemplateId], foreignColumns: [courseTemplates.organizationId, courseTemplates.id] }),
  check("student_courses_check", sql`${t.completedLessons} <= ${t.totalLessons}`),
  check("student_courses_completed_lessons_check", sql`${t.completedLessons} >= 0`),
  check("student_courses_total_lessons_check", sql`${t.totalLessons} > 0`),
  check("student_courses_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("student_courses_paid_lessons_check", sql`${t.paidLessons} >= 0 and ${t.paidLessons} <= ${t.totalLessons}`),
  check("student_courses_status_check", sql`${t.status} in ('active', 'paused', 'completed', 'cancelled')`),
]);

/**
 * Scheduled lesson in an organization and a specific physical school/branch.
 * organizationId is the tenant boundary; schoolId is the canonical location FK.
 * Snapshot fields preserve the historical display values and are not authorization keys.
 */
export const lessons = pgTable("lessons", {
  /** Stable lesson identifier. */
  id: uuid("id").defaultRandom().primaryKey(),
  /** Tenant that owns the lesson, student, instructor, and selected school. */
  organizationId: uuid("organization_id").notNull(),
  /** Organization-scoped student attending this lesson. */
  studentId: uuid("student_id").notNull(),
  /** Organization-scoped instructor assigned to teach this lesson. */
  instructorId: uuid("instructor_id").notNull(),
  /** Optional enrollment/course progress record this lesson contributes to. */
  studentCourseId: uuid("student_course_id"),
  /** Optional organization lesson-type reference; snapshot remains readable if the type is renamed. */
  lessonTypeId: uuid("lesson_type_id"),
  /** Lesson type display name captured when the lesson was created. */
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  /** Course display name captured for historical presentation. */
  courseNameSnapshot: text("course_name_snapshot"),
  /** Ordinal of this lesson in the enrolled course, when applicable. */
  lessonNumber: integer("lesson_number"),
  /** Total course units captured when this lesson was scheduled. */
  courseTotalSnapshot: integer("course_total_snapshot"),
  /** Planned/recorded lesson duration in minutes. */
  durationMinutes: integer("duration_minutes").notNull(),
  /** Scheduled start instant, stored with timezone. */
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  /** Scheduled end instant; must be later than startsAt. */
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  /** Lifecycle status: scheduled, completed, cancelled, no_show, or needs_confirmation. */
  status: text("status").notNull().default("scheduled"),
  /** Agreed lesson price, in currency units; nullable when not set. */
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  /** ISO-style three-letter currency code for priceAmount. */
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  /** Optional private lesson notes visible according to organization access rules. */
  notes: text("notes"),
  /** Canonical school/branch location for this lesson; required by all new lesson writes. NULL only during legacy backfill. */
  schoolId: uuid("school_id"),
  /** Historical display name of the school at scheduling time; never used for authorization. */
  schoolNameSnapshot: text("school_name_snapshot"),
  /** Legacy school ID snapshot retained for migration/backfill compatibility; new code uses schoolId. */
  schoolIdSnapshot: uuid("school_id_snapshot"),
  /** Historical UI color of the school at scheduling time; never an identifier or authorization value. */
  schoolColorSnapshot: text("school_color_snapshot"),
  /** Optional rental cost associated with this lesson. */
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  /** External calendar event identifier, when linked to a provider event. */
  externalCalendarEventId: text("external_calendar_event_id"),
  /** Record creation timestamp. */
  createdAt: createdAt(),
  /** Timestamp of the most recent lesson update. */
  updatedAt: updatedAt(),
  /** Soft-delete timestamp; NULL means the lesson is active. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  index("idx_lessons_org_school_start").on(t.organizationId, t.schoolId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "lessons_organization_id_school_id_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }),
  foreignKey({ name: "lessons_organization_id_school_id_snapshot_fkey", columns: [t.organizationId, t.schoolIdSnapshot], foreignColumns: [schools.organizationId, schools.id] }),
  check("lessons_school_color_snapshot_check", sql`${t.schoolColorSnapshot} is null or ${t.schoolColorSnapshot} ~ '^#[0-9A-Fa-f]{6}$'`),
  foreignKey({ name: "lessons_organization_id_student_course_id_fkey", columns: [t.organizationId, t.studentCourseId], foreignColumns: [studentCourses.organizationId, studentCourses.id] }),
  foreignKey({ name: "lessons_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  check("lessons_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
]);


export const instructorCalendarProposals = pgTable("instructor_calendar_proposals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  lessonId: uuid("lesson_id").notNull(),
  createdByUserId: uuid("created_by_user_id").notNull(),
  originalStartsAt: timestamp("original_starts_at", { withTimezone: true }).notNull(),
  originalEndsAt: timestamp("original_ends_at", { withTimezone: true }).notNull(),
  proposedStartsAt: timestamp("proposed_starts_at", { withTimezone: true }).notNull(),
  proposedEndsAt: timestamp("proposed_ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  resolvedByUserId: uuid("resolved_by_user_id"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "instructor_calendar_proposals_org_instructor_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "instructor_calendar_proposals_org_lesson_fkey", columns: [t.organizationId, t.lessonId], foreignColumns: [lessons.organizationId, lessons.id] }),
  foreignKey({ name: "instructor_calendar_proposals_created_by_user_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "instructor_calendar_proposals_resolved_by_user_fkey", columns: [t.resolvedByUserId], foreignColumns: [users.id] }),
  unique("instructor_calendar_proposals_org_id_id_key").on(t.organizationId, t.id),
  index("idx_instructor_calendar_proposals_org_status_start").on(t.organizationId, t.status, t.proposedStartsAt),
  index("idx_instructor_calendar_proposals_instructor_updated").on(t.organizationId, t.instructorId, t.updatedAt),
  uniqueIndex("uq_instructor_calendar_proposals_pending_lesson").on(t.organizationId, t.lessonId).where(sql`${t.status} = 'pending'`),
  check("instructor_calendar_proposals_original_range_check", sql`${t.originalEndsAt} > ${t.originalStartsAt}`),
  check("instructor_calendar_proposals_proposed_range_check", sql`${t.proposedEndsAt} > ${t.proposedStartsAt}`),
  check("instructor_calendar_proposals_status_check", sql`${t.status} in ('pending', 'accepted', 'rejected', 'withdrawn', 'expired')`),
  check("instructor_calendar_proposals_version_check", sql`${t.version} > 0`),
]);

export const googleOAuthTransactions = pgTable("google_oauth_transactions", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  userId: uuid("user_id").notNull(),
  stateHash: text("state_hash").notNull(),
  codeVerifierCiphertext: text("code_verifier_ciphertext").notNull(),
  encryptionKeyVersion: text("encryption_key_version").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "google_oauth_transactions_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "google_oauth_transactions_organization_id_user_id_fkey", columns: [t.organizationId, t.userId], foreignColumns: [organizationMembers.organizationId, organizationMembers.userId] }),
  unique("google_oauth_transactions_state_hash_key").on(t.stateHash),
  index("idx_google_oauth_transactions_expires_at").on(t.expiresAt),
  check("google_oauth_transactions_state_hash_check", sql`length(${t.stateHash}) = 64 and ${t.stateHash} ~ '^[0-9a-f]{64}$'`),
  check("google_oauth_transactions_encryption_key_version_check", sql`${t.encryptionKeyVersion} ~ '^[0-9]+$'`),
]);

export const lessonCalendarSync = pgTable("lesson_calendar_sync", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  lessonId: uuid("lesson_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  connectionId: uuid("connection_id").notNull(),
  providerEventId: text("provider_event_id"),
  desiredAction: text("desired_action").notNull().default("upsert"),
  syncStatus: text("sync_status").notNull().default("pending"),
  attemptCount: integer("attempt_count").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
  lastErrorCode: text("last_error_code"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "lesson_calendar_sync_organization_id_lesson_id_fkey", columns: [t.organizationId, t.lessonId], foreignColumns: [lessons.organizationId, lessons.id] }),
  foreignKey({ name: "lesson_calendar_sync_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "lesson_calendar_sync_organization_id_connection_id_fkey", columns: [t.organizationId, t.connectionId], foreignColumns: [googleCalendarConnections.organizationId, googleCalendarConnections.id] }),
  unique("lesson_cal_sync_org_lesson_connection_key").on(t.organizationId, t.lessonId, t.connectionId),
  index("idx_lesson_calendar_sync_pending").on(t.organizationId, t.syncStatus, t.nextAttemptAt),
  check("lesson_calendar_sync_desired_action_check", sql`${t.desiredAction} in ('upsert', 'delete')`),
  check("lesson_calendar_sync_sync_status_check", sql`${t.syncStatus} in ('pending', 'synced', 'failed')`),
  check("lesson_calendar_sync_attempt_count_check", sql`${t.attemptCount} >= 0`),
]);

export const payments = pgTable("payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonId: uuid("lesson_id"),
  amount: numeric("amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  paymentMethod: text("payment_method"),
  status: text("status").notNull().default("paid"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "payments_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_payments_student_paid").on(t.organizationId, t.studentId, t.paidAt),
  foreignKey({ name: "payments_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "payments_organization_id_student_course_id_fkey", columns: [t.organizationId, t.studentCourseId], foreignColumns: [studentCourses.organizationId, studentCourses.id] }),
  foreignKey({ name: "payments_organization_id_lesson_id_fkey", columns: [t.organizationId, t.lessonId], foreignColumns: [lessons.organizationId, lessons.id] }),
  check("payments_amount_check", sql`${t.amount} > 0`),
  check("payments_payment_method_check", sql`${t.paymentMethod} in ('cash', 'card', 'bank_transfer', 'online', 'other')`),
  check("payments_status_check", sql`${t.status} in ('pending', 'paid', 'refunded', 'cancelled')`),
]);

export const mobileSyncMappings = pgTable("mobile_sync_mappings", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  entityType: text("entity_type").notNull(),
  localId: text("local_id").notNull(),
  remoteId: uuid("remote_id").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "mobile_sync_mappings_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "mobile_sync_mappings_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  unique("mobile_sync_mappings_org_instructor_entity_local_key").on(t.organizationId, t.instructorId, t.entityType, t.localId),
  unique("mobile_sync_mappings_org_instructor_entity_remote_key").on(t.organizationId, t.instructorId, t.entityType, t.remoteId),
  check("mobile_sync_mappings_entity_type_check", sql`${t.entityType} in ('school', 'student', 'lesson_type', 'course_template', 'student_course', 'lesson', 'payment')`),
  check("mobile_sync_mappings_local_id_check", sql`length(${t.localId}) between 1 and 200`),
]);

export const organizationWeeklySchedules = pgTable("organization_weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  /** NULL denotes the organization showcase; a UUID binds this operational schedule to one school. */
  schoolId: uuid("school_id"),
  name: text("name").notNull().default("Графік мотошколи"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  slotStepMinutes: smallint("slot_step_minutes").notNull().default(15),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "organization_weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "organization_weekly_schedules_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  index("idx_organization_weekly_schedules_school_active").on(t.organizationId, t.schoolId, t.isActive, t.effectiveFrom),
  unique("organization_weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  check("organization_weekly_schedules_slot_step_check", sql`${t.slotStepMinutes} in (0, 15, 30, 60)`),
]);

export const organizationScheduleIntervals = pgTable("organization_schedule_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  weeklyScheduleId: uuid("weekly_schedule_id").notNull(),
  dayOfWeek: smallint("day_of_week").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_schedule_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_organization_schedule_intervals_weekly_day").on(t.weeklyScheduleId, t.dayOfWeek),
  foreignKey({ name: "organization_schedule_intervals_organization_id_weekly_schedule_id_fkey", columns: [t.organizationId, t.weeklyScheduleId], foreignColumns: [organizationWeeklySchedules.organizationId, organizationWeeklySchedules.id] }),
  check("organization_schedule_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("organization_schedule_intervals_day_of_week_check", sql`${t.dayOfWeek} between 0 and 6`),
  check("organization_schedule_intervals_interval_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);


export const organizationScheduleOverrides = pgTable("organization_schedule_overrides", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  /** NULL denotes an organization showcase exception; a UUID scopes it to one school. */
  schoolId: uuid("school_id"),
  overrideDate: date("override_date").notNull(),
  isWorkingDay: boolean("is_working_day").notNull(),
  note: text("note"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "organization_schedule_overrides_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "organization_schedule_overrides_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("organization_schedule_overrides_organization_id_id_key").on(t.organizationId, t.id),
  uniqueIndex("organization_schedule_overrides_org_date_showcase_key").on(t.organizationId, t.overrideDate).where(sql`${t.schoolId} is null`),
  uniqueIndex("organization_schedule_overrides_org_school_date_key").on(t.organizationId, t.schoolId, t.overrideDate).where(sql`${t.schoolId} is not null`),
  index("idx_organization_schedule_overrides_date").on(t.organizationId, t.overrideDate),
  index("idx_organization_schedule_overrides_school_date").on(t.organizationId, t.schoolId, t.overrideDate),
]);

export const organizationScheduleOverrideIntervals = pgTable("organization_schedule_override_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  scheduleOverrideId: uuid("schedule_override_id").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_schedule_override_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "organization_schedule_override_intervals_org_override_fkey", columns: [t.organizationId, t.scheduleOverrideId], foreignColumns: [organizationScheduleOverrides.organizationId, organizationScheduleOverrides.id] }),
  check("organization_schedule_override_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("organization_schedule_override_intervals_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  slotStepMinutes: smallint("slot_step_minutes").notNull().default(15),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  check("weekly_schedules_slot_step_check", sql`${t.slotStepMinutes} in (0, 15, 30, 60)`),
]);

export const scheduleIntervals = pgTable("schedule_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  weeklyScheduleId: uuid("weekly_schedule_id").notNull(),
  dayOfWeek: smallint("day_of_week").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "schedule_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_schedule_intervals_weekly_day").on(t.weeklyScheduleId, t.dayOfWeek),
  foreignKey({ name: "schedule_intervals_organization_id_weekly_schedule_id_fkey", columns: [t.organizationId, t.weeklyScheduleId], foreignColumns: [weeklySchedules.organizationId, weeklySchedules.id] }),
  check("schedule_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("schedule_intervals_day_of_week_check", sql`${t.dayOfWeek} between 0 and 6`),
  check("schedule_intervals_interval_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);

export const scheduleOverrides = pgTable("schedule_overrides", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  overrideDate: date("override_date").notNull(),
  isWorkingDay: boolean("is_working_day").notNull(),
  note: text("note"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "schedule_overrides_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("schedule_overrides_organization_id_id_key").on(t.organizationId, t.id),
  unique("schedule_overrides_organization_id_instructor_id_override_d_key").on(t.organizationId, t.instructorId, t.overrideDate),
  index("idx_schedule_overrides_instructor_date").on(t.organizationId, t.instructorId, t.overrideDate),
  foreignKey({ name: "schedule_overrides_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
]);

export const scheduleOverrideIntervals = pgTable("schedule_override_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  scheduleOverrideId: uuid("schedule_override_id").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "schedule_override_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "schedule_override_intervals_organization_id_schedule_overr_fkey", columns: [t.organizationId, t.scheduleOverrideId], foreignColumns: [scheduleOverrides.organizationId, scheduleOverrides.id] }),
  check("schedule_override_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("schedule_override_intervals_interval_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);

export const bookingRequests = pgTable("booking_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentId: uuid("student_id"),
  studentName: text("student_name").notNull(),
  studentPhone: text("student_phone").notNull(),
  studentEmail: text("student_email"),
  schoolId: uuid("school_id"),
  lessonTypeId: uuid("lesson_type_id"),
  courseTemplateId: uuid("course_template_id"),
  itemType: text("item_type").notNull().default("lesson"),
  itemNameSnapshot: text("item_name_snapshot"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  privacyConsentAt: timestamp("privacy_consent_at", { withTimezone: true }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  status: text("status").notNull().default("pending_confirmation"),
  studentMessage: text("student_message"),
  instructorNote: text("instructor_note"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "booking_requests_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_booking_requests_instructor_status").on(t.organizationId, t.instructorId, t.status, t.startsAt),
  foreignKey({ name: "booking_requests_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "booking_requests_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  check("booking_requests_duration_minutes_check", sql`${t.durationMinutes} in (60, 90, 120)`),
  foreignKey({ name: "booking_requests_school_fk", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }),
  foreignKey({ name: "booking_requests_lesson_type_fk", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  foreignKey({ name: "booking_requests_course_template_fk", columns: [t.organizationId, t.courseTemplateId], foreignColumns: [courseTemplates.organizationId, courseTemplates.id] }),
  check("booking_requests_item_type_check", sql`${t.itemType} in ('lesson', 'course')`),
  check("booking_requests_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("booking_requests_status_check", sql`${t.status} in ('pending_confirmation', 'confirmed', 'rejected', 'cancelled', 'expired')`),
]);

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  actorUserId: uuid("actor_user_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  details: jsonb("details").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "audit_logs_actor_user_id_fkey", columns: [t.actorUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "audit_logs_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_audit_logs_org_created").on(t.organizationId, t.createdAt.desc().nullsFirst()),
]);

export const syncRecords = pgTable("sync_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  deviceId: text("device_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  syncStatus: text("sync_status").notNull().default("pending"),
  localUpdatedAt: timestamp("local_updated_at", { withTimezone: true }),
  serverUpdatedAt: timestamp("server_updated_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "sync_records_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("sync_records_organization_id_device_id_entity_type_entity_i_key").on(t.organizationId, t.deviceId, t.entityType, t.entityId),
  index("idx_sync_records_device_status").on(t.organizationId, t.deviceId, t.syncStatus),
  check("sync_records_sync_status_check", sql`${t.syncStatus} in ('pending', 'synced', 'failed', 'conflict')`),
]);

export const schemaMigrations = pgTable("schema_migrations", {
  version: text("version").primaryKey(),
  name: text("name").notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow(),
});
// CI validation 9

// CI validation: OAuth migration newline check


/**
 * Platform-level administrators are separate from school organization memberships.
 * The single super_admin is bootstrapped from PLATFORM_SUPER_ADMIN_EMAIL and then
 * bound to the immutable internal users.id. Admins cannot grant or revoke access.
 */
export const platformAdmins = pgTable("platform_admins", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id"),
  email: text("email").notNull(),
  role: text("role").notNull(),
  status: text("status").notNull().default("active"),
  createdByUserId: uuid("created_by_user_id"),
  createdAt: createdAt(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "platform_admins_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "platform_admins_created_by_user_id_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  uniqueIndex("platform_admins_user_id_key").on(t.userId).where(sql`${t.userId} is not null`),
  index("idx_platform_admins_status_role").on(t.status, t.role),
  uniqueIndex("platform_admins_email_key").on(sql`lower(${t.email})`),
  uniqueIndex("platform_admins_single_super_admin_idx").on(t.role).where(sql`${t.role} = 'super_admin' and ${t.status} = 'active'`),
  check("platform_admins_role_check", sql`${t.role} in ('super_admin', 'admin', 'support', 'viewer')`),
  check("platform_admins_status_check", sql`${t.status} in ('active', 'revoked')`),
  check("platform_admins_super_admin_immutable_check", sql`${t.role} <> 'super_admin' or ${t.status} = 'active'`),
]);

export const platformAdminAuditLogs = pgTable("platform_admin_audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorUserId: uuid("actor_user_id").notNull(),
  targetUserId: uuid("target_user_id"),
  targetEmail: text("target_email"),
  action: text("action").notNull(),
  details: jsonb("details").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "platform_admin_audit_logs_actor_user_id_fkey", columns: [t.actorUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "platform_admin_audit_logs_target_user_id_fkey", columns: [t.targetUserId], foreignColumns: [users.id] }),
  index("idx_platform_admin_audit_created").on(t.createdAt.desc().nullsFirst()),
  check("platform_admin_audit_logs_action_check", sql`${t.action} in ('admin_granted', 'admin_role_changed', 'admin_revoked', 'super_admin_bootstrapped', 'admin_login', 'school_creation_access_requested', 'school_creation_access_approved', 'school_created')`),
]);


/** One-time authorization to create exactly one school after manual payment confirmation. */
export const schoolCreationAccess = pgTable("school_creation_access", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull(),
  email: text("email").notNull(),
  status: text("status").notNull().default("pending"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  approvedByUserId: uuid("approved_by_user_id"),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  organizationId: uuid("organization_id"),
}, (t) => [
  foreignKey({ name: "school_creation_access_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "school_creation_access_approved_by_user_id_fkey", columns: [t.approvedByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "school_creation_access_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("school_creation_access_user_id_key").on(t.userId),
  index("idx_school_creation_access_status_requested").on(t.status, t.requestedAt),
  check("school_creation_access_status_check", sql`${t.status} in ('pending', 'approved', 'consumed')`),
  check("school_creation_access_approval_metadata_check", sql`(${t.status} = 'pending' and ${t.approvedAt} is null and ${t.approvedByUserId} is null and ${t.consumedAt} is null and ${t.organizationId} is null) or (${t.status} = 'approved' and ${t.approvedAt} is not null and ${t.approvedByUserId} is not null and ${t.consumedAt} is null and ${t.organizationId} is null) or (${t.status} = 'consumed' and ${t.approvedAt} is not null and ${t.approvedByUserId} is not null and ${t.consumedAt} is not null and ${t.organizationId} is not null)`),
]);
`),
  check("organizations_public_theme_check", sql`${t.publicTheme} in ('system', 'light', 'dark')`),
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  authProvider: text("auth_provider").notNull().default("google"),
  authSubject: text("auth_subject"),
  email: text("email").notNull(),
  fullName: text("full_name"),
  avatarUrl: text("avatar_url"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique("users_auth_provider_auth_subject_key").on(t.authProvider, t.authSubject),
  unique("users_email_key").on(t.email),
]);

export const organizationMembers = pgTable("organization_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  role: text("role").notNull(),
  status: text("status").notNull().default("active"),
  joinedAt: timestamp("joined_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_members_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "organization_members_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("organization_members_organization_id_user_id_key").on(t.organizationId, t.userId),
  index("idx_members_user").on(t.userId, t.status),
  check("organization_members_role_check", sql`${t.role} in ('owner', 'admin', 'instructor')`),
  check("organization_members_status_check", sql`${t.status} in ('invited', 'active', 'suspended', 'left')`),
]);

export const instructors = pgTable("instructors", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id"),
  displayName: text("display_name").notNull(),
  phone: text("phone"),
  email: text("email"),
  color: text("color"),
  isActive: boolean("is_active").notNull().default(true),
  publicBookingEnabled: boolean("public_booking_enabled").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "instructors_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "instructors_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("instructors_organization_id_user_id_key").on(t.organizationId, t.userId),
  unique("instructors_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_instructors_org_active").on(t.organizationId, t.isActive),
]);


export const googleCalendarConnections = pgTable("google_calendar_connections", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  authorizedByUserId: uuid("authorized_by_user_id").notNull(),
  provider: text("provider").notNull().default("google"),
  googleSubject: text("google_subject").notNull(),
  googleEmail: text("google_email").notNull(),
  refreshTokenCiphertext: text("refresh_token_ciphertext").notNull(),
  encryptionKeyVersion: text("encryption_key_version").notNull(),
  calendarId: text("calendar_id"),
  calendarSummary: text("calendar_summary"),
  status: text("status").notNull().default("active"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "google_calendar_connections_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "google_calendar_connections_authorized_by_user_id_fkey", columns: [t.authorizedByUserId], foreignColumns: [users.id] }),
  unique("google_calendar_connections_organization_id_id_key").on(t.organizationId, t.id),
  unique("gcal_conn_org_instructor_provider_key").on(t.organizationId, t.instructorId, t.provider),
  index("idx_google_calendar_connections_org_instructor_status").on(t.organizationId, t.instructorId, t.status),
  check("google_calendar_connections_provider_check", sql`${t.provider} = 'google'`),
  check("google_calendar_connections_status_check", sql`${t.status} in ('active', 'reauthorization_required', 'disconnected')`),
]);

export const organizationInvites = pgTable("organization_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  email: text("email").notNull(),
  role: text("role").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdByUserId: uuid("created_by_user_id"),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_invites_created_by_user_id_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "organization_invites_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("organization_invites_token_hash_key").on(t.tokenHash),
  check("organization_invites_role_check", sql`${t.role} in ('admin', 'instructor')`),
]);

export const students = pgTable("students", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  primaryInstructorId: uuid("primary_instructor_id"),
  createdByUserId: uuid("created_by_user_id"),
  createdByInstructorId: uuid("created_by_instructor_id"),
  createdByRole: text("created_by_role"),
  fullName: text("full_name").notNull(),
  phone: text("phone"),
  email: text("email"),
  telegram: text("telegram"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "students_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("students_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_students_org_name").on(t.organizationId, t.fullName),
  index("idx_students_org_phone").on(t.organizationId, t.phone),
  foreignKey({ name: "students_organization_id_primary_instructor_id_fkey", columns: [t.organizationId, t.primaryInstructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "students_created_by_user_id_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "students_organization_id_created_by_instructor_id_fkey", columns: [t.organizationId, t.createdByInstructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  check("students_created_by_role_check", sql`${t.createdByRole} is null or ${t.createdByRole} in ('admin', 'instructor')`),
  check("students_creator_metadata_check", sql`(${t.createdByRole} is null and ${t.createdByUserId} is null and ${t.createdByInstructorId} is null) or (${t.createdByRole} = 'admin' and ${t.createdByUserId} is not null and ${t.createdByInstructorId} is null) or (${t.createdByRole} = 'instructor' and ${t.createdByUserId} is not null and ${t.createdByInstructorId} is not null)`),
  check("students_status_check", sql`${t.status} in ('active', 'paused', 'completed', 'archived')`),
]);

/**
 * Physical school locations (the main location and its branches) inside an organization.
 * This table does not own students or course catalogs; those are organization-scoped.
 */
export const schools = pgTable("schools", {
  /** Stable identifier for this school/branch; referenced by assignments and lesson location data. */
  id: uuid("id").defaultRandom().primaryKey(),
  /** Tenant owner. Every school and branch belongs to exactly one organization. */
  organizationId: uuid("organization_id").notNull(),
  /** Display name, normally "<organization> — <branch subname>"; does not rename the organization. */
  name: text("name").notNull(),
  /** Public address displayed only when the school profile is published. */
  address: text("address"),
  /** UI-only branch color indicator (hex); never use as an identifier or authorization input. */
  color: text("color").notNull().default("#64748B"),
  /** Whether this location is available for new scheduling; historical references must be retained. */
  isActive: boolean("is_active").notNull().default(true),
  /** Marks the single canonical main location for this organization; at most one true row per organization. */
  isMain: boolean("is_main").notNull().default(false),
  /** Creation timestamp; used for audit/order and legacy bootstrap tie-breaking, not main-school identity. */
  createdAt: createdAt(),
  /** Last modification timestamp, including display name, color, active state, or main marker changes. */
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "schools_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("schools_organization_id_id_key").on(t.organizationId, t.id),
  unique("schools_organization_id_name_key").on(t.organizationId, t.name),
  uniqueIndex("schools_one_main_per_org_idx").on(t.organizationId).where(sql`${t.isMain} = true`),
]);

export const instructorSchoolAssignments = pgTable("instructor_school_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "instructor_school_assignments_org_instructor_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }).onDelete("cascade"),
  foreignKey({ name: "instructor_school_assignments_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("instructor_school_assignments_org_instructor_school_key").on(t.organizationId, t.instructorId, t.schoolId),
  index("idx_instructor_school_assignments_instructor").on(t.organizationId, t.instructorId),
]);

/** Instructor-specific presentation settings for a school's lessons. */
export const instructorSchoolPreferences = pgTable("instructor_school_preferences", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  color: text("color").notNull().default("#64748B"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "instructor_school_preferences_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "instructor_school_preferences_organization_id_school_id_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }),
  unique("instructor_school_preferences_org_instructor_school_key").on(t.organizationId, t.instructorId, t.schoolId),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
  check("instructor_school_preferences_color_check", sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
]);

export const lessonTypes = pgTable("lesson_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  defaultDurationMinutes: integer("default_duration_minutes"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  isActive: boolean("is_active").notNull().default(true),
  publicBookingEnabled: boolean("public_booking_enabled").notNull().default(false),
  courseLength: integer("course_length"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "lesson_types_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lesson_types_organization_id_id_key").on(t.organizationId, t.id),
  unique("lesson_types_organization_id_name_key").on(t.organizationId, t.name),
  check("lesson_types_default_duration_minutes_check", sql`${t.defaultDurationMinutes} > 0`),
  check("lesson_types_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lesson_types_course_length_check", sql`${t.courseLength} is null or ${t.courseLength} > 0`),
]);

export const courseTemplates = pgTable("course_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  lessonTypeId: uuid("lesson_type_id"),
  name: text("name").notNull(),
  totalLessons: integer("total_lessons").notNull(),
  description: text("description"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "course_templates_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("course_templates_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "course_templates_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  check("course_templates_total_lessons_check", sql`${t.totalLessons} > 0`),
  check("course_templates_price_amount_check", sql`${t.priceAmount} >= 0`),
]);

/**
 * Explicit availability of an organization-owned one-off lesson type at a school/branch.
 * The lesson type remains canonical and shared by the organization; this join row only
 * controls whether the item is offered for new lessons at the selected physical school.
 * Historical lessons and student-course snapshots are not affected by deleting this row.
 */
export const lessonTypeSchoolAvailability = pgTable("lesson_type_school_availability", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  lessonTypeId: uuid("lesson_type_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "lesson_type_school_availability_org_type_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }).onDelete("cascade"),
  foreignKey({ name: "lesson_type_school_availability_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("lesson_type_school_availability_org_type_school_key").on(t.organizationId, t.lessonTypeId, t.schoolId),
  index("idx_lesson_type_school_availability_school").on(t.organizationId, t.schoolId),
]);

/**
 * Explicit availability of an organization-owned course template at a school/branch.
 * Course templates are not duplicated per branch; this table stores only availability.
 * Removing an association never deletes assigned student courses or lesson history.
 */
export const courseTemplateSchoolAvailability = pgTable("course_template_school_availability", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  courseTemplateId: uuid("course_template_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "course_template_school_availability_org_template_fkey", columns: [t.organizationId, t.courseTemplateId], foreignColumns: [courseTemplates.organizationId, courseTemplates.id] }).onDelete("cascade"),
  foreignKey({ name: "course_template_school_availability_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("course_template_school_availability_org_template_school_key").on(t.organizationId, t.courseTemplateId, t.schoolId),
  index("idx_course_template_school_availability_school").on(t.organizationId, t.schoolId),
]);

export const studentCourses = pgTable("student_courses", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  courseTemplateId: uuid("course_template_id"),
  nameSnapshot: text("name_snapshot").notNull(),
  totalLessons: integer("total_lessons").notNull(),
  completedLessons: integer("completed_lessons").notNull().default(0),
  status: text("status").notNull().default("active"),
  startedOn: date("started_on"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  paidLessons: integer("paid_lessons").notNull().default(0),
  isClosed: boolean("is_closed").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "student_courses_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("student_courses_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_courses_student_status").on(t.organizationId, t.studentId, t.status),
  foreignKey({ name: "student_courses_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "student_courses_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "student_courses_organization_id_course_template_id_fkey", columns: [t.organizationId, t.courseTemplateId], foreignColumns: [courseTemplates.organizationId, courseTemplates.id] }),
  check("student_courses_check", sql`${t.completedLessons} <= ${t.totalLessons}`),
  check("student_courses_completed_lessons_check", sql`${t.completedLessons} >= 0`),
  check("student_courses_total_lessons_check", sql`${t.totalLessons} > 0`),
  check("student_courses_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("student_courses_paid_lessons_check", sql`${t.paidLessons} >= 0 and ${t.paidLessons} <= ${t.totalLessons}`),
  check("student_courses_status_check", sql`${t.status} in ('active', 'paused', 'completed', 'cancelled')`),
]);

/**
 * Scheduled lesson in an organization and a specific physical school/branch.
 * organizationId is the tenant boundary; schoolId is the canonical location FK.
 * Snapshot fields preserve the historical display values and are not authorization keys.
 */
export const lessons = pgTable("lessons", {
  /** Stable lesson identifier. */
  id: uuid("id").defaultRandom().primaryKey(),
  /** Tenant that owns the lesson, student, instructor, and selected school. */
  organizationId: uuid("organization_id").notNull(),
  /** Organization-scoped student attending this lesson. */
  studentId: uuid("student_id").notNull(),
  /** Organization-scoped instructor assigned to teach this lesson. */
  instructorId: uuid("instructor_id").notNull(),
  /** Optional enrollment/course progress record this lesson contributes to. */
  studentCourseId: uuid("student_course_id"),
  /** Optional organization lesson-type reference; snapshot remains readable if the type is renamed. */
  lessonTypeId: uuid("lesson_type_id"),
  /** Lesson type display name captured when the lesson was created. */
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  /** Course display name captured for historical presentation. */
  courseNameSnapshot: text("course_name_snapshot"),
  /** Ordinal of this lesson in the enrolled course, when applicable. */
  lessonNumber: integer("lesson_number"),
  /** Total course units captured when this lesson was scheduled. */
  courseTotalSnapshot: integer("course_total_snapshot"),
  /** Planned/recorded lesson duration in minutes. */
  durationMinutes: integer("duration_minutes").notNull(),
  /** Scheduled start instant, stored with timezone. */
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  /** Scheduled end instant; must be later than startsAt. */
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  /** Lifecycle status: scheduled, completed, cancelled, no_show, or needs_confirmation. */
  status: text("status").notNull().default("scheduled"),
  /** Agreed lesson price, in currency units; nullable when not set. */
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  /** ISO-style three-letter currency code for priceAmount. */
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  /** Optional private lesson notes visible according to organization access rules. */
  notes: text("notes"),
  /** Canonical school/branch location for this lesson; required by all new lesson writes. NULL only during legacy backfill. */
  schoolId: uuid("school_id"),
  /** Historical display name of the school at scheduling time; never used for authorization. */
  schoolNameSnapshot: text("school_name_snapshot"),
  /** Legacy school ID snapshot retained for migration/backfill compatibility; new code uses schoolId. */
  schoolIdSnapshot: uuid("school_id_snapshot"),
  /** Historical UI color of the school at scheduling time; never an identifier or authorization value. */
  schoolColorSnapshot: text("school_color_snapshot"),
  /** Optional rental cost associated with this lesson. */
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  /** External calendar event identifier, when linked to a provider event. */
  externalCalendarEventId: text("external_calendar_event_id"),
  /** Record creation timestamp. */
  createdAt: createdAt(),
  /** Timestamp of the most recent lesson update. */
  updatedAt: updatedAt(),
  /** Soft-delete timestamp; NULL means the lesson is active. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  index("idx_lessons_org_school_start").on(t.organizationId, t.schoolId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "lessons_organization_id_school_id_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }),
  foreignKey({ name: "lessons_organization_id_school_id_snapshot_fkey", columns: [t.organizationId, t.schoolIdSnapshot], foreignColumns: [schools.organizationId, schools.id] }),
  check("lessons_school_color_snapshot_check", sql`${t.schoolColorSnapshot} is null or ${t.schoolColorSnapshot} ~ '^#[0-9A-Fa-f]{6}$'`),
  foreignKey({ name: "lessons_organization_id_student_course_id_fkey", columns: [t.organizationId, t.studentCourseId], foreignColumns: [studentCourses.organizationId, studentCourses.id] }),
  foreignKey({ name: "lessons_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  check("lessons_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
]);


export const instructorCalendarProposals = pgTable("instructor_calendar_proposals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  lessonId: uuid("lesson_id").notNull(),
  createdByUserId: uuid("created_by_user_id").notNull(),
  originalStartsAt: timestamp("original_starts_at", { withTimezone: true }).notNull(),
  originalEndsAt: timestamp("original_ends_at", { withTimezone: true }).notNull(),
  proposedStartsAt: timestamp("proposed_starts_at", { withTimezone: true }).notNull(),
  proposedEndsAt: timestamp("proposed_ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  resolvedByUserId: uuid("resolved_by_user_id"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "instructor_calendar_proposals_org_instructor_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "instructor_calendar_proposals_org_lesson_fkey", columns: [t.organizationId, t.lessonId], foreignColumns: [lessons.organizationId, lessons.id] }),
  foreignKey({ name: "instructor_calendar_proposals_created_by_user_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "instructor_calendar_proposals_resolved_by_user_fkey", columns: [t.resolvedByUserId], foreignColumns: [users.id] }),
  unique("instructor_calendar_proposals_org_id_id_key").on(t.organizationId, t.id),
  index("idx_instructor_calendar_proposals_org_status_start").on(t.organizationId, t.status, t.proposedStartsAt),
  index("idx_instructor_calendar_proposals_instructor_updated").on(t.organizationId, t.instructorId, t.updatedAt),
  uniqueIndex("uq_instructor_calendar_proposals_pending_lesson").on(t.organizationId, t.lessonId).where(sql`${t.status} = 'pending'`),
  check("instructor_calendar_proposals_original_range_check", sql`${t.originalEndsAt} > ${t.originalStartsAt}`),
  check("instructor_calendar_proposals_proposed_range_check", sql`${t.proposedEndsAt} > ${t.proposedStartsAt}`),
  check("instructor_calendar_proposals_status_check", sql`${t.status} in ('pending', 'accepted', 'rejected', 'withdrawn', 'expired')`),
  check("instructor_calendar_proposals_version_check", sql`${t.version} > 0`),
]);

export const googleOAuthTransactions = pgTable("google_oauth_transactions", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  userId: uuid("user_id").notNull(),
  stateHash: text("state_hash").notNull(),
  codeVerifierCiphertext: text("code_verifier_ciphertext").notNull(),
  encryptionKeyVersion: text("encryption_key_version").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "google_oauth_transactions_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "google_oauth_transactions_organization_id_user_id_fkey", columns: [t.organizationId, t.userId], foreignColumns: [organizationMembers.organizationId, organizationMembers.userId] }),
  unique("google_oauth_transactions_state_hash_key").on(t.stateHash),
  index("idx_google_oauth_transactions_expires_at").on(t.expiresAt),
  check("google_oauth_transactions_state_hash_check", sql`length(${t.stateHash}) = 64 and ${t.stateHash} ~ '^[0-9a-f]{64}$'`),
  check("google_oauth_transactions_encryption_key_version_check", sql`${t.encryptionKeyVersion} ~ '^[0-9]+$'`),
]);

export const lessonCalendarSync = pgTable("lesson_calendar_sync", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  lessonId: uuid("lesson_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  connectionId: uuid("connection_id").notNull(),
  providerEventId: text("provider_event_id"),
  desiredAction: text("desired_action").notNull().default("upsert"),
  syncStatus: text("sync_status").notNull().default("pending"),
  attemptCount: integer("attempt_count").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
  lastErrorCode: text("last_error_code"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "lesson_calendar_sync_organization_id_lesson_id_fkey", columns: [t.organizationId, t.lessonId], foreignColumns: [lessons.organizationId, lessons.id] }),
  foreignKey({ name: "lesson_calendar_sync_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "lesson_calendar_sync_organization_id_connection_id_fkey", columns: [t.organizationId, t.connectionId], foreignColumns: [googleCalendarConnections.organizationId, googleCalendarConnections.id] }),
  unique("lesson_cal_sync_org_lesson_connection_key").on(t.organizationId, t.lessonId, t.connectionId),
  index("idx_lesson_calendar_sync_pending").on(t.organizationId, t.syncStatus, t.nextAttemptAt),
  check("lesson_calendar_sync_desired_action_check", sql`${t.desiredAction} in ('upsert', 'delete')`),
  check("lesson_calendar_sync_sync_status_check", sql`${t.syncStatus} in ('pending', 'synced', 'failed')`),
  check("lesson_calendar_sync_attempt_count_check", sql`${t.attemptCount} >= 0`),
]);

export const payments = pgTable("payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonId: uuid("lesson_id"),
  amount: numeric("amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  paymentMethod: text("payment_method"),
  status: text("status").notNull().default("paid"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "payments_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_payments_student_paid").on(t.organizationId, t.studentId, t.paidAt),
  foreignKey({ name: "payments_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "payments_organization_id_student_course_id_fkey", columns: [t.organizationId, t.studentCourseId], foreignColumns: [studentCourses.organizationId, studentCourses.id] }),
  foreignKey({ name: "payments_organization_id_lesson_id_fkey", columns: [t.organizationId, t.lessonId], foreignColumns: [lessons.organizationId, lessons.id] }),
  check("payments_amount_check", sql`${t.amount} > 0`),
  check("payments_payment_method_check", sql`${t.paymentMethod} in ('cash', 'card', 'bank_transfer', 'online', 'other')`),
  check("payments_status_check", sql`${t.status} in ('pending', 'paid', 'refunded', 'cancelled')`),
]);

export const mobileSyncMappings = pgTable("mobile_sync_mappings", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  entityType: text("entity_type").notNull(),
  localId: text("local_id").notNull(),
  remoteId: uuid("remote_id").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "mobile_sync_mappings_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "mobile_sync_mappings_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  unique("mobile_sync_mappings_org_instructor_entity_local_key").on(t.organizationId, t.instructorId, t.entityType, t.localId),
  unique("mobile_sync_mappings_org_instructor_entity_remote_key").on(t.organizationId, t.instructorId, t.entityType, t.remoteId),
  check("mobile_sync_mappings_entity_type_check", sql`${t.entityType} in ('school', 'student', 'lesson_type', 'course_template', 'student_course', 'lesson', 'payment')`),
  check("mobile_sync_mappings_local_id_check", sql`length(${t.localId}) between 1 and 200`),
]);

export const organizationWeeklySchedules = pgTable("organization_weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  /** NULL denotes the organization showcase; a UUID binds this operational schedule to one school. */
  schoolId: uuid("school_id"),
  name: text("name").notNull().default("Графік мотошколи"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  slotStepMinutes: smallint("slot_step_minutes").notNull().default(15),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "organization_weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "organization_weekly_schedules_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  index("idx_organization_weekly_schedules_school_active").on(t.organizationId, t.schoolId, t.isActive, t.effectiveFrom),
  unique("organization_weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  check("organization_weekly_schedules_slot_step_check", sql`${t.slotStepMinutes} in (0, 15, 30, 60)`),
]);

export const organizationScheduleIntervals = pgTable("organization_schedule_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  weeklyScheduleId: uuid("weekly_schedule_id").notNull(),
  dayOfWeek: smallint("day_of_week").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_schedule_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_organization_schedule_intervals_weekly_day").on(t.weeklyScheduleId, t.dayOfWeek),
  foreignKey({ name: "organization_schedule_intervals_organization_id_weekly_schedule_id_fkey", columns: [t.organizationId, t.weeklyScheduleId], foreignColumns: [organizationWeeklySchedules.organizationId, organizationWeeklySchedules.id] }),
  check("organization_schedule_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("organization_schedule_intervals_day_of_week_check", sql`${t.dayOfWeek} between 0 and 6`),
  check("organization_schedule_intervals_interval_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);


export const organizationScheduleOverrides = pgTable("organization_schedule_overrides", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  /** NULL denotes an organization showcase exception; a UUID scopes it to one school. */
  schoolId: uuid("school_id"),
  overrideDate: date("override_date").notNull(),
  isWorkingDay: boolean("is_working_day").notNull(),
  note: text("note"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "organization_schedule_overrides_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "organization_schedule_overrides_org_school_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }).onDelete("cascade"),
  unique("organization_schedule_overrides_organization_id_id_key").on(t.organizationId, t.id),
  uniqueIndex("organization_schedule_overrides_org_date_showcase_key").on(t.organizationId, t.overrideDate).where(sql`${t.schoolId} is null`),
  uniqueIndex("organization_schedule_overrides_org_school_date_key").on(t.organizationId, t.schoolId, t.overrideDate).where(sql`${t.schoolId} is not null`),
  index("idx_organization_schedule_overrides_date").on(t.organizationId, t.overrideDate),
  index("idx_organization_schedule_overrides_school_date").on(t.organizationId, t.schoolId, t.overrideDate),
]);

export const organizationScheduleOverrideIntervals = pgTable("organization_schedule_override_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  scheduleOverrideId: uuid("schedule_override_id").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "organization_schedule_override_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "organization_schedule_override_intervals_org_override_fkey", columns: [t.organizationId, t.scheduleOverrideId], foreignColumns: [organizationScheduleOverrides.organizationId, organizationScheduleOverrides.id] }),
  check("organization_schedule_override_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("organization_schedule_override_intervals_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  slotStepMinutes: smallint("slot_step_minutes").notNull().default(15),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  check("weekly_schedules_slot_step_check", sql`${t.slotStepMinutes} in (0, 15, 30, 60)`),
]);

export const scheduleIntervals = pgTable("schedule_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  weeklyScheduleId: uuid("weekly_schedule_id").notNull(),
  dayOfWeek: smallint("day_of_week").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "schedule_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_schedule_intervals_weekly_day").on(t.weeklyScheduleId, t.dayOfWeek),
  foreignKey({ name: "schedule_intervals_organization_id_weekly_schedule_id_fkey", columns: [t.organizationId, t.weeklyScheduleId], foreignColumns: [weeklySchedules.organizationId, weeklySchedules.id] }),
  check("schedule_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("schedule_intervals_day_of_week_check", sql`${t.dayOfWeek} between 0 and 6`),
  check("schedule_intervals_interval_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);

export const scheduleOverrides = pgTable("schedule_overrides", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  overrideDate: date("override_date").notNull(),
  isWorkingDay: boolean("is_working_day").notNull(),
  note: text("note"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "schedule_overrides_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("schedule_overrides_organization_id_id_key").on(t.organizationId, t.id),
  unique("schedule_overrides_organization_id_instructor_id_override_d_key").on(t.organizationId, t.instructorId, t.overrideDate),
  index("idx_schedule_overrides_instructor_date").on(t.organizationId, t.instructorId, t.overrideDate),
  foreignKey({ name: "schedule_overrides_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
]);

export const scheduleOverrideIntervals = pgTable("schedule_override_intervals", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  scheduleOverrideId: uuid("schedule_override_id").notNull(),
  intervalType: text("interval_type").notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "schedule_override_intervals_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  foreignKey({ name: "schedule_override_intervals_organization_id_schedule_overr_fkey", columns: [t.organizationId, t.scheduleOverrideId], foreignColumns: [scheduleOverrides.organizationId, scheduleOverrides.id] }),
  check("schedule_override_intervals_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("schedule_override_intervals_interval_type_check", sql`${t.intervalType} in ('work', 'break')`),
]);

export const bookingRequests = pgTable("booking_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentId: uuid("student_id"),
  studentName: text("student_name").notNull(),
  studentPhone: text("student_phone").notNull(),
  studentEmail: text("student_email"),
  schoolId: uuid("school_id"),
  lessonTypeId: uuid("lesson_type_id"),
  courseTemplateId: uuid("course_template_id"),
  itemType: text("item_type").notNull().default("lesson"),
  itemNameSnapshot: text("item_name_snapshot"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  privacyConsentAt: timestamp("privacy_consent_at", { withTimezone: true }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  status: text("status").notNull().default("pending"),
  studentMessage: text("student_message"),
  instructorNote: text("instructor_note"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "booking_requests_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_booking_requests_instructor_status").on(t.organizationId, t.instructorId, t.status, t.startsAt),
  foreignKey({ name: "booking_requests_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "booking_requests_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  check("booking_requests_duration_minutes_check", sql`${t.durationMinutes} in (60, 90, 120)`),
  foreignKey({ name: "booking_requests_organization_id_school_id_fkey", columns: [t.organizationId, t.schoolId], foreignColumns: [schools.organizationId, schools.id] }),
  foreignKey({ name: "booking_requests_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  foreignKey({ name: "booking_requests_organization_id_course_template_id_fkey", columns: [t.organizationId, t.courseTemplateId], foreignColumns: [courseTemplates.organizationId, courseTemplates.id] }),
  check("booking_requests_item_type_check", sql`${t.itemType} in ('lesson', 'course')`),
  check("booking_requests_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("booking_requests_status_check", sql`${t.status} in ('pending_confirmation', 'confirmed', 'rejected', 'cancelled', 'expired')`),
]);

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  actorUserId: uuid("actor_user_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  details: jsonb("details").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "audit_logs_actor_user_id_fkey", columns: [t.actorUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "audit_logs_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  index("idx_audit_logs_org_created").on(t.organizationId, t.createdAt.desc().nullsFirst()),
]);

export const syncRecords = pgTable("sync_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  deviceId: text("device_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  syncStatus: text("sync_status").notNull().default("pending"),
  localUpdatedAt: timestamp("local_updated_at", { withTimezone: true }),
  serverUpdatedAt: timestamp("server_updated_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "sync_records_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("sync_records_organization_id_device_id_entity_type_entity_i_key").on(t.organizationId, t.deviceId, t.entityType, t.entityId),
  index("idx_sync_records_device_status").on(t.organizationId, t.deviceId, t.syncStatus),
  check("sync_records_sync_status_check", sql`${t.syncStatus} in ('pending', 'synced', 'failed', 'conflict')`),
]);

export const schemaMigrations = pgTable("schema_migrations", {
  version: text("version").primaryKey(),
  name: text("name").notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow(),
});
// CI validation 9

// CI validation: OAuth migration newline check


/**
 * Platform-level administrators are separate from school organization memberships.
 * The single super_admin is bootstrapped from PLATFORM_SUPER_ADMIN_EMAIL and then
 * bound to the immutable internal users.id. Admins cannot grant or revoke access.
 */
export const platformAdmins = pgTable("platform_admins", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id"),
  email: text("email").notNull(),
  role: text("role").notNull(),
  status: text("status").notNull().default("active"),
  createdByUserId: uuid("created_by_user_id"),
  createdAt: createdAt(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "platform_admins_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "platform_admins_created_by_user_id_fkey", columns: [t.createdByUserId], foreignColumns: [users.id] }),
  uniqueIndex("platform_admins_user_id_key").on(t.userId).where(sql`${t.userId} is not null`),
  index("idx_platform_admins_status_role").on(t.status, t.role),
  uniqueIndex("platform_admins_email_key").on(sql`lower(${t.email})`),
  uniqueIndex("platform_admins_single_super_admin_idx").on(t.role).where(sql`${t.role} = 'super_admin' and ${t.status} = 'active'`),
  check("platform_admins_role_check", sql`${t.role} in ('super_admin', 'admin', 'support', 'viewer')`),
  check("platform_admins_status_check", sql`${t.status} in ('active', 'revoked')`),
  check("platform_admins_super_admin_immutable_check", sql`${t.role} <> 'super_admin' or ${t.status} = 'active'`),
]);

export const platformAdminAuditLogs = pgTable("platform_admin_audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorUserId: uuid("actor_user_id").notNull(),
  targetUserId: uuid("target_user_id"),
  targetEmail: text("target_email"),
  action: text("action").notNull(),
  details: jsonb("details").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: "platform_admin_audit_logs_actor_user_id_fkey", columns: [t.actorUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "platform_admin_audit_logs_target_user_id_fkey", columns: [t.targetUserId], foreignColumns: [users.id] }),
  index("idx_platform_admin_audit_created").on(t.createdAt.desc().nullsFirst()),
  check("platform_admin_audit_logs_action_check", sql`${t.action} in ('admin_granted', 'admin_role_changed', 'admin_revoked', 'super_admin_bootstrapped', 'admin_login', 'school_creation_access_requested', 'school_creation_access_approved', 'school_created')`),
]);


/** One-time authorization to create exactly one school after manual payment confirmation. */
export const schoolCreationAccess = pgTable("school_creation_access", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull(),
  email: text("email").notNull(),
  status: text("status").notNull().default("pending"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  approvedByUserId: uuid("approved_by_user_id"),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  organizationId: uuid("organization_id"),
}, (t) => [
  foreignKey({ name: "school_creation_access_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }),
  foreignKey({ name: "school_creation_access_approved_by_user_id_fkey", columns: [t.approvedByUserId], foreignColumns: [users.id] }),
  foreignKey({ name: "school_creation_access_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("school_creation_access_user_id_key").on(t.userId),
  index("idx_school_creation_access_status_requested").on(t.status, t.requestedAt),
  check("school_creation_access_status_check", sql`${t.status} in ('pending', 'approved', 'consumed')`),
  check("school_creation_access_approval_metadata_check", sql`(${t.status} = 'pending' and ${t.approvedAt} is null and ${t.approvedByUserId} is null and ${t.consumedAt} is null and ${t.organizationId} is null) or (${t.status} = 'approved' and ${t.approvedAt} is not null and ${t.approvedByUserId} is not null and ${t.consumedAt} is null and ${t.organizationId} is null) or (${t.status} = 'consumed' and ${t.approvedAt} is not null and ${t.approvedByUserId} is not null and ${t.consumedAt} is not null and ${t.organizationId} is not null)`),
]);
