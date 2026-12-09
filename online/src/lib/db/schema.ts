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
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  check("organizations_name_check", sql`length(trim(${t.name})) between 1 and 160`),
  check("organizations_organization_type_check", sql`${t.organizationType} in ('school', 'private_instructor', 'training_center', 'other')`),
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
  check("students_status_check", sql`${t.status} in ('active', 'paused', 'completed', 'archived')`),
]);

export const schools = pgTable("schools", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#64748B"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "schools_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("schools_organization_id_id_key").on(t.organizationId, t.id),
  unique("schools_organization_id_name_key").on(t.organizationId, t.name),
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
  check("instructor_school_preferences_color_check", sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),

export const lessonTypes = pgTable("lesson_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  defaultDurationMinutes: integer("default_duration_minutes"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  isActive: boolean("is_active").notNull().default(true),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  schoolIdSnapshot: uuid("school_id_snapshot"),
  schoolColorSnapshot: text("school_color_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "lessons_organization_id_student_course_id_fkey", columns: [t.organizationId, t.studentCourseId], foreignColumns: [studentCourses.organizationId, studentCourses.id] }),
  foreignKey({ name: "lessons_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  foreignKey({ name: "lessons_organization_id_school_id_snapshot_fkey", columns: [t.organizationId, t.schoolIdSnapshot], foreignColumns: [schools.organizationId, schools.id] }),
  check("lessons_school_color_snapshot_check", sql`${t.schoolColorSnapshot} is null or ${t.schoolColorSnapshot} ~ '^#[0-9A-Fa-f]{6}$'`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  check("lessons_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),

export const lessonTypes = pgTable("lesson_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  defaultDurationMinutes: integer("default_duration_minutes"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  isActive: boolean("is_active").notNull().default(true),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  schoolIdSnapshot: uuid("school_id_snapshot"),
  schoolColorSnapshot: text("school_color_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "lessons_organization_id_student_course_id_fkey", columns: [t.organizationId, t.studentCourseId], foreignColumns: [studentCourses.organizationId, studentCourses.id] }),
  foreignKey({ name: "lessons_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  foreignKey({ name: "lessons_organization_id_school_id_snapshot_fkey", columns: [t.organizationId, t.schoolIdSnapshot], foreignColumns: [schools.organizationId, schools.id] }),
  check("lessons_school_color_snapshot_check", sql`${t.schoolColorSnapshot} is null or ${t.schoolColorSnapshot} ~ '^#[0-9A-Fa-f]{6}
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  check("lessons_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  check("lessons_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),

export const lessonTypes = pgTable("lesson_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  defaultDurationMinutes: integer("default_duration_minutes"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  isActive: boolean("is_active").notNull().default(true),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  schoolIdSnapshot: uuid("school_id_snapshot"),
  schoolColorSnapshot: text("school_color_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
  foreignKey({ name: "lessons_organization_id_student_course_id_fkey", columns: [t.organizationId, t.studentCourseId], foreignColumns: [studentCourses.organizationId, studentCourses.id] }),
  foreignKey({ name: "lessons_organization_id_lesson_type_id_fkey", columns: [t.organizationId, t.lessonTypeId], foreignColumns: [lessonTypes.organizationId, lessonTypes.id] }),
  foreignKey({ name: "lessons_organization_id_school_id_snapshot_fkey", columns: [t.organizationId, t.schoolIdSnapshot], foreignColumns: [schools.organizationId, schools.id] }),
  check("lessons_school_color_snapshot_check", sql`${t.schoolColorSnapshot} is null or ${t.schoolColorSnapshot} ~ '^#[0-9A-Fa-f]{6}
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  check("lessons_check", sql`${t.endsAt} > ${t.startsAt}`),
  check("lessons_check1", sql`(${t.lessonNumber} is null and ${t.courseTotalSnapshot} is null) or (${t.lessonNumber} is not null and ${t.courseTotalSnapshot} is not null)`),
  check("lessons_course_total_snapshot_check", sql`${t.courseTotalSnapshot} > 0`),
  check("lessons_duration_minutes_check", sql`${t.durationMinutes} > 0`),
  check("lessons_lesson_number_check", sql`${t.lessonNumber} > 0`),
  check("lessons_price_amount_check", sql`${t.priceAmount} >= 0`),
  check("lessons_rent_amount_check", sql`${t.rentAmount} >= 0`),
  check("lessons_status_check", sql`${t.status} in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation')`),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
`),
  index("idx_instructor_school_preferences_instructor").on(t.organizationId, t.instructorId),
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

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  studentId: uuid("student_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  studentCourseId: uuid("student_course_id"),
  lessonTypeId: uuid("lesson_type_id"),
  lessonTypeNameSnapshot: text("lesson_type_name_snapshot").notNull(),
  courseNameSnapshot: text("course_name_snapshot"),
  lessonNumber: integer("lesson_number"),
  courseTotalSnapshot: integer("course_total_snapshot"),
  durationMinutes: integer("duration_minutes").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("scheduled"),
  priceAmount: numeric("price_amount", { precision: 12, scale: 2 }),
  currency: char("currency", { length: 3 }).notNull().default("UAH"),
  notes: text("notes"),
  schoolNameSnapshot: text("school_name_snapshot"),
  rentAmount: numeric("rent_amount", { precision: 12, scale: 2 }),
  externalCalendarEventId: text("external_calendar_event_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  foreignKey({ name: "lessons_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("lessons_organization_id_id_key").on(t.organizationId, t.id),
  index("idx_lessons_instructor_start").on(t.organizationId, t.instructorId, t.startsAt),
  index("idx_lessons_student_start").on(t.organizationId, t.studentId, t.startsAt),
  foreignKey({ name: "lessons_organization_id_student_id_fkey", columns: [t.organizationId, t.studentId], foreignColumns: [students.organizationId, students.id] }),
  foreignKey({ name: "lessons_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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

export const weeklySchedules = pgTable("weekly_schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  instructorId: uuid("instructor_id").notNull(),
  name: text("name").notNull().default("Основний графік"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  isActive: boolean("is_active").notNull().default(true),
  effectiveFrom: date("effective_from").notNull().default(sql`CURRENT_DATE`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: "weekly_schedules_organization_id_fkey", columns: [t.organizationId], foreignColumns: [organizations.id] }),
  unique("weekly_schedules_organization_id_id_key").on(t.organizationId, t.id),
  foreignKey({ name: "weekly_schedules_organization_id_instructor_id_fkey", columns: [t.organizationId, t.instructorId], foreignColumns: [instructors.organizationId, instructors.id] }),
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
  check("booking_requests_status_check", sql`${t.status} in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired')`),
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
