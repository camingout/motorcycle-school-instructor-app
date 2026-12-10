CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "booking_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"student_id" uuid,
	"student_name" text NOT NULL,
	"student_phone" text NOT NULL,
	"student_email" text,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"student_message" text,
	"instructor_note" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_requests_duration_minutes_check" CHECK ("booking_requests"."duration_minutes" in (60, 90, 120)),
	CONSTRAINT "booking_requests_status_check" CHECK ("booking_requests"."status" in ('pending', 'confirmed', 'rejected', 'cancelled', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "course_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lesson_type_id" uuid,
	"name" text NOT NULL,
	"total_lessons" integer NOT NULL,
	"description" text,
	"price_amount" numeric(12, 2),
	"currency" char(3) DEFAULT 'UAH' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_templates_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "course_templates_total_lessons_check" CHECK ("course_templates"."total_lessons" > 0),
	CONSTRAINT "course_templates_price_amount_check" CHECK ("course_templates"."price_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "google_calendar_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"authorized_by_user_id" uuid NOT NULL,
	"provider" text DEFAULT 'google' NOT NULL,
	"google_subject" text NOT NULL,
	"google_email" text NOT NULL,
	"refresh_token_ciphertext" text NOT NULL,
	"encryption_key_version" text NOT NULL,
	"calendar_id" text,
	"calendar_summary" text,
	"status" text DEFAULT 'active' NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_calendar_connections_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "gcal_conn_org_instructor_provider_key" UNIQUE("organization_id","instructor_id","provider"),
	CONSTRAINT "google_calendar_connections_provider_check" CHECK ("google_calendar_connections"."provider" = 'google'),
	CONSTRAINT "google_calendar_connections_status_check" CHECK ("google_calendar_connections"."status" in ('active', 'reauthorization_required', 'disconnected'))
);
--> statement-breakpoint
CREATE TABLE "google_oauth_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"state_hash" text NOT NULL,
	"code_verifier_ciphertext" text NOT NULL,
	"encryption_key_version" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_oauth_transactions_state_hash_key" UNIQUE("state_hash"),
	CONSTRAINT "google_oauth_transactions_state_hash_check" CHECK (length("google_oauth_transactions"."state_hash") = 64 and "google_oauth_transactions"."state_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "google_oauth_transactions_encryption_key_version_check" CHECK ("google_oauth_transactions"."encryption_key_version" ~ '^[0-9]+$')
);
--> statement-breakpoint
CREATE TABLE "instructor_calendar_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"original_starts_at" timestamp with time zone NOT NULL,
	"original_ends_at" timestamp with time zone NOT NULL,
	"proposed_starts_at" timestamp with time zone NOT NULL,
	"proposed_ends_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"resolved_by_user_id" uuid,
	"resolved_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instructor_calendar_proposals_org_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "instructor_calendar_proposals_original_range_check" CHECK ("instructor_calendar_proposals"."original_ends_at" > "instructor_calendar_proposals"."original_starts_at"),
	CONSTRAINT "instructor_calendar_proposals_proposed_range_check" CHECK ("instructor_calendar_proposals"."proposed_ends_at" > "instructor_calendar_proposals"."proposed_starts_at"),
	CONSTRAINT "instructor_calendar_proposals_status_check" CHECK ("instructor_calendar_proposals"."status" in ('pending', 'accepted', 'rejected', 'withdrawn', 'expired')),
	CONSTRAINT "instructor_calendar_proposals_version_check" CHECK ("instructor_calendar_proposals"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "instructor_school_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"school_id" uuid NOT NULL,
	"color" text DEFAULT '#64748B' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instructor_school_preferences_org_instructor_school_key" UNIQUE("organization_id","instructor_id","school_id"),
	CONSTRAINT "instructor_school_preferences_color_check" CHECK ("instructor_school_preferences"."color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "instructors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid,
	"display_name" text NOT NULL,
	"phone" text,
	"email" text,
	"color" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instructors_organization_id_user_id_key" UNIQUE("organization_id","user_id"),
	CONSTRAINT "instructors_organization_id_id_key" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "lesson_calendar_sync" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"provider_event_id" text,
	"desired_action" text DEFAULT 'upsert' NOT NULL,
	"sync_status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"last_error_code" text,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_cal_sync_org_lesson_connection_key" UNIQUE("organization_id","lesson_id","connection_id"),
	CONSTRAINT "lesson_calendar_sync_desired_action_check" CHECK ("lesson_calendar_sync"."desired_action" in ('upsert', 'delete')),
	CONSTRAINT "lesson_calendar_sync_sync_status_check" CHECK ("lesson_calendar_sync"."sync_status" in ('pending', 'synced', 'failed')),
	CONSTRAINT "lesson_calendar_sync_attempt_count_check" CHECK ("lesson_calendar_sync"."attempt_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "lesson_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"default_duration_minutes" integer,
	"price_amount" numeric(12, 2),
	"currency" char(3) DEFAULT 'UAH' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"course_length" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_types_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "lesson_types_organization_id_name_key" UNIQUE("organization_id","name"),
	CONSTRAINT "lesson_types_default_duration_minutes_check" CHECK ("lesson_types"."default_duration_minutes" > 0),
	CONSTRAINT "lesson_types_price_amount_check" CHECK ("lesson_types"."price_amount" >= 0),
	CONSTRAINT "lesson_types_course_length_check" CHECK ("lesson_types"."course_length" is null or "lesson_types"."course_length" > 0)
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"student_course_id" uuid,
	"lesson_type_id" uuid,
	"lesson_type_name_snapshot" text NOT NULL,
	"course_name_snapshot" text,
	"lesson_number" integer,
	"course_total_snapshot" integer,
	"duration_minutes" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"price_amount" numeric(12, 2),
	"currency" char(3) DEFAULT 'UAH' NOT NULL,
	"notes" text,
	"school_name_snapshot" text,
	"school_id_snapshot" uuid,
	"school_color_snapshot" text,
	"rent_amount" numeric(12, 2),
	"external_calendar_event_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "lessons_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "lessons_school_color_snapshot_check" CHECK ("lessons"."school_color_snapshot" is null or "lessons"."school_color_snapshot" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "lessons_check" CHECK ("lessons"."ends_at" > "lessons"."starts_at"),
	CONSTRAINT "lessons_check1" CHECK (("lessons"."lesson_number" is null and "lessons"."course_total_snapshot" is null) or ("lessons"."lesson_number" is not null and "lessons"."course_total_snapshot" is not null)),
	CONSTRAINT "lessons_course_total_snapshot_check" CHECK ("lessons"."course_total_snapshot" > 0),
	CONSTRAINT "lessons_duration_minutes_check" CHECK ("lessons"."duration_minutes" > 0),
	CONSTRAINT "lessons_lesson_number_check" CHECK ("lessons"."lesson_number" > 0),
	CONSTRAINT "lessons_price_amount_check" CHECK ("lessons"."price_amount" >= 0),
	CONSTRAINT "lessons_rent_amount_check" CHECK ("lessons"."rent_amount" >= 0),
	CONSTRAINT "lessons_status_check" CHECK ("lessons"."status" in ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation'))
);
--> statement-breakpoint
CREATE TABLE "mobile_sync_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"entity_type" text NOT NULL,
	"local_id" text NOT NULL,
	"remote_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mobile_sync_mappings_org_instructor_entity_local_key" UNIQUE("organization_id","instructor_id","entity_type","local_id"),
	CONSTRAINT "mobile_sync_mappings_org_instructor_entity_remote_key" UNIQUE("organization_id","instructor_id","entity_type","remote_id"),
	CONSTRAINT "mobile_sync_mappings_entity_type_check" CHECK ("mobile_sync_mappings"."entity_type" in ('school', 'student', 'lesson_type', 'course_template', 'student_course', 'lesson', 'payment')),
	CONSTRAINT "mobile_sync_mappings_local_id_check" CHECK (length("mobile_sync_mappings"."local_id") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "organization_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_invites_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "organization_invites_role_check" CHECK ("organization_invites"."role" in ('admin', 'instructor'))
);
--> statement-breakpoint
CREATE TABLE "organization_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"joined_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_members_organization_id_user_id_key" UNIQUE("organization_id","user_id"),
	CONSTRAINT "organization_members_role_check" CHECK ("organization_members"."role" in ('owner', 'admin', 'instructor')),
	CONSTRAINT "organization_members_status_check" CHECK ("organization_members"."status" in ('invited', 'active', 'suspended', 'left'))
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"organization_type" text DEFAULT 'school' NOT NULL,
	"email" text,
	"phone" text,
	"timezone" text DEFAULT 'Europe/Kyiv' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "organizations_name_check" CHECK (length(trim("organizations"."name")) between 1 and 160),
	CONSTRAINT "organizations_organization_type_check" CHECK ("organizations"."organization_type" in ('school', 'private_instructor', 'training_center', 'other'))
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"student_course_id" uuid,
	"lesson_id" uuid,
	"amount" numeric(12, 2),
	"currency" char(3) DEFAULT 'UAH' NOT NULL,
	"payment_method" text,
	"status" text DEFAULT 'paid' NOT NULL,
	"paid_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_amount_check" CHECK ("payments"."amount" > 0),
	CONSTRAINT "payments_payment_method_check" CHECK ("payments"."payment_method" in ('cash', 'card', 'bank_transfer', 'online', 'other')),
	CONSTRAINT "payments_status_check" CHECK ("payments"."status" in ('pending', 'paid', 'refunded', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "schedule_intervals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"weekly_schedule_id" uuid NOT NULL,
	"day_of_week" smallint NOT NULL,
	"interval_type" text NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_intervals_check" CHECK ("schedule_intervals"."ends_at" > "schedule_intervals"."starts_at"),
	CONSTRAINT "schedule_intervals_day_of_week_check" CHECK ("schedule_intervals"."day_of_week" between 0 and 6),
	CONSTRAINT "schedule_intervals_interval_type_check" CHECK ("schedule_intervals"."interval_type" in ('work', 'break'))
);
--> statement-breakpoint
CREATE TABLE "schedule_override_intervals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"schedule_override_id" uuid NOT NULL,
	"interval_type" text NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_override_intervals_check" CHECK ("schedule_override_intervals"."ends_at" > "schedule_override_intervals"."starts_at"),
	CONSTRAINT "schedule_override_intervals_interval_type_check" CHECK ("schedule_override_intervals"."interval_type" in ('work', 'break'))
);
--> statement-breakpoint
CREATE TABLE "schedule_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"override_date" date NOT NULL,
	"is_working_day" boolean NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_overrides_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "schedule_overrides_organization_id_instructor_id_override_d_key" UNIQUE("organization_id","instructor_id","override_date")
);
--> statement-breakpoint
CREATE TABLE "schema_migrations" (
	"version" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"color" text DEFAULT '#64748B' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schools_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "schools_organization_id_name_key" UNIQUE("organization_id","name")
);
--> statement-breakpoint
CREATE TABLE "student_courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"course_template_id" uuid,
	"name_snapshot" text NOT NULL,
	"total_lessons" integer NOT NULL,
	"completed_lessons" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"started_on" date,
	"completed_at" timestamp with time zone,
	"price_amount" numeric(12, 2),
	"currency" char(3) DEFAULT 'UAH' NOT NULL,
	"paid_lessons" integer DEFAULT 0 NOT NULL,
	"is_closed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_courses_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "student_courses_check" CHECK ("student_courses"."completed_lessons" <= "student_courses"."total_lessons"),
	CONSTRAINT "student_courses_completed_lessons_check" CHECK ("student_courses"."completed_lessons" >= 0),
	CONSTRAINT "student_courses_total_lessons_check" CHECK ("student_courses"."total_lessons" > 0),
	CONSTRAINT "student_courses_price_amount_check" CHECK ("student_courses"."price_amount" >= 0),
	CONSTRAINT "student_courses_paid_lessons_check" CHECK ("student_courses"."paid_lessons" >= 0 and "student_courses"."paid_lessons" <= "student_courses"."total_lessons"),
	CONSTRAINT "student_courses_status_check" CHECK ("student_courses"."status" in ('active', 'paused', 'completed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"primary_instructor_id" uuid,
	"full_name" text NOT NULL,
	"phone" text,
	"email" text,
	"telegram" text,
	"notes" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "students_organization_id_id_key" UNIQUE("organization_id","id"),
	CONSTRAINT "students_status_check" CHECK ("students"."status" in ('active', 'paused', 'completed', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "sync_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"device_id" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"sync_status" text DEFAULT 'pending' NOT NULL,
	"local_updated_at" timestamp with time zone,
	"server_updated_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_records_organization_id_device_id_entity_type_entity_i_key" UNIQUE("organization_id","device_id","entity_type","entity_id"),
	CONSTRAINT "sync_records_sync_status_check" CHECK ("sync_records"."sync_status" in ('pending', 'synced', 'failed', 'conflict'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_provider" text DEFAULT 'google' NOT NULL,
	"auth_subject" text,
	"email" text NOT NULL,
	"full_name" text,
	"avatar_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_auth_provider_auth_subject_key" UNIQUE("auth_provider","auth_subject"),
	CONSTRAINT "users_email_key" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "weekly_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"name" text DEFAULT 'Основний графік' NOT NULL,
	"timezone" text DEFAULT 'Europe/Kyiv' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_schedules_organization_id_id_key" UNIQUE("organization_id","id")
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_organization_id_student_id_fkey" FOREIGN KEY ("organization_id","student_id") REFERENCES "public"."students"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_templates" ADD CONSTRAINT "course_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_templates" ADD CONSTRAINT "course_templates_organization_id_lesson_type_id_fkey" FOREIGN KEY ("organization_id","lesson_type_id") REFERENCES "public"."lesson_types"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_authorized_by_user_id_fkey" FOREIGN KEY ("authorized_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_oauth_transactions" ADD CONSTRAINT "google_oauth_transactions_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_oauth_transactions" ADD CONSTRAINT "google_oauth_transactions_organization_id_user_id_fkey" FOREIGN KEY ("organization_id","user_id") REFERENCES "public"."organization_members"("organization_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals" ADD CONSTRAINT "instructor_calendar_proposals_org_instructor_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals" ADD CONSTRAINT "instructor_calendar_proposals_org_lesson_fkey" FOREIGN KEY ("organization_id","lesson_id") REFERENCES "public"."lessons"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals" ADD CONSTRAINT "instructor_calendar_proposals_created_by_user_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals" ADD CONSTRAINT "instructor_calendar_proposals_resolved_by_user_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_school_preferences" ADD CONSTRAINT "instructor_school_preferences_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_school_preferences" ADD CONSTRAINT "instructor_school_preferences_organization_id_school_id_fkey" FOREIGN KEY ("organization_id","school_id") REFERENCES "public"."schools"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructors" ADD CONSTRAINT "instructors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructors" ADD CONSTRAINT "instructors_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_calendar_sync" ADD CONSTRAINT "lesson_calendar_sync_organization_id_lesson_id_fkey" FOREIGN KEY ("organization_id","lesson_id") REFERENCES "public"."lessons"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_calendar_sync" ADD CONSTRAINT "lesson_calendar_sync_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_calendar_sync" ADD CONSTRAINT "lesson_calendar_sync_organization_id_connection_id_fkey" FOREIGN KEY ("organization_id","connection_id") REFERENCES "public"."google_calendar_connections"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_types" ADD CONSTRAINT "lesson_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_organization_id_student_id_fkey" FOREIGN KEY ("organization_id","student_id") REFERENCES "public"."students"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_organization_id_school_id_snapshot_fkey" FOREIGN KEY ("organization_id","school_id_snapshot") REFERENCES "public"."schools"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_organization_id_student_course_id_fkey" FOREIGN KEY ("organization_id","student_course_id") REFERENCES "public"."student_courses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_organization_id_lesson_type_id_fkey" FOREIGN KEY ("organization_id","lesson_type_id") REFERENCES "public"."lesson_types"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mobile_sync_mappings" ADD CONSTRAINT "mobile_sync_mappings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mobile_sync_mappings" ADD CONSTRAINT "mobile_sync_mappings_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_student_id_fkey" FOREIGN KEY ("organization_id","student_id") REFERENCES "public"."students"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_student_course_id_fkey" FOREIGN KEY ("organization_id","student_course_id") REFERENCES "public"."student_courses"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_lesson_id_fkey" FOREIGN KEY ("organization_id","lesson_id") REFERENCES "public"."lessons"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_intervals" ADD CONSTRAINT "schedule_intervals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_intervals" ADD CONSTRAINT "schedule_intervals_organization_id_weekly_schedule_id_fkey" FOREIGN KEY ("organization_id","weekly_schedule_id") REFERENCES "public"."weekly_schedules"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_override_intervals" ADD CONSTRAINT "schedule_override_intervals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_override_intervals" ADD CONSTRAINT "schedule_override_intervals_organization_id_schedule_overr_fkey" FOREIGN KEY ("organization_id","schedule_override_id") REFERENCES "public"."schedule_overrides"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_overrides" ADD CONSTRAINT "schedule_overrides_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_overrides" ADD CONSTRAINT "schedule_overrides_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_courses" ADD CONSTRAINT "student_courses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_courses" ADD CONSTRAINT "student_courses_organization_id_student_id_fkey" FOREIGN KEY ("organization_id","student_id") REFERENCES "public"."students"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_courses" ADD CONSTRAINT "student_courses_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_courses" ADD CONSTRAINT "student_courses_organization_id_course_template_id_fkey" FOREIGN KEY ("organization_id","course_template_id") REFERENCES "public"."course_templates"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_organization_id_primary_instructor_id_fkey" FOREIGN KEY ("organization_id","primary_instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_records" ADD CONSTRAINT "sync_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_schedules" ADD CONSTRAINT "weekly_schedules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_schedules" ADD CONSTRAINT "weekly_schedules_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_logs_org_created" ON "audit_logs" USING btree ("organization_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "idx_booking_requests_instructor_status" ON "booking_requests" USING btree ("organization_id","instructor_id","status","starts_at");--> statement-breakpoint
CREATE INDEX "idx_google_calendar_connections_org_instructor_status" ON "google_calendar_connections" USING btree ("organization_id","instructor_id","status");--> statement-breakpoint
CREATE INDEX "idx_google_oauth_transactions_expires_at" ON "google_oauth_transactions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_instructor_calendar_proposals_org_status_start" ON "instructor_calendar_proposals" USING btree ("organization_id","status","proposed_starts_at");--> statement-breakpoint
CREATE INDEX "idx_instructor_calendar_proposals_instructor_updated" ON "instructor_calendar_proposals" USING btree ("organization_id","instructor_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_instructor_calendar_proposals_pending_lesson" ON "instructor_calendar_proposals" USING btree ("organization_id","lesson_id") WHERE "instructor_calendar_proposals"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "idx_instructor_school_preferences_instructor" ON "instructor_school_preferences" USING btree ("organization_id","instructor_id");--> statement-breakpoint
CREATE INDEX "idx_instructors_org_active" ON "instructors" USING btree ("organization_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_lesson_calendar_sync_pending" ON "lesson_calendar_sync" USING btree ("organization_id","sync_status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "idx_lessons_instructor_start" ON "lessons" USING btree ("organization_id","instructor_id","starts_at");--> statement-breakpoint
CREATE INDEX "idx_lessons_student_start" ON "lessons" USING btree ("organization_id","student_id","starts_at");--> statement-breakpoint
CREATE INDEX "idx_members_user" ON "organization_members" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "idx_payments_student_paid" ON "payments" USING btree ("organization_id","student_id","paid_at");--> statement-breakpoint
CREATE INDEX "idx_schedule_intervals_weekly_day" ON "schedule_intervals" USING btree ("weekly_schedule_id","day_of_week");--> statement-breakpoint
CREATE INDEX "idx_schedule_overrides_instructor_date" ON "schedule_overrides" USING btree ("organization_id","instructor_id","override_date");--> statement-breakpoint
CREATE INDEX "idx_courses_student_status" ON "student_courses" USING btree ("organization_id","student_id","status");--> statement-breakpoint
CREATE INDEX "idx_students_org_name" ON "students" USING btree ("organization_id","full_name");--> statement-breakpoint
CREATE INDEX "idx_students_org_phone" ON "students" USING btree ("organization_id","phone");--> statement-breakpoint
CREATE INDEX "idx_sync_records_device_status" ON "sync_records" USING btree ("organization_id","device_id","sync_status");