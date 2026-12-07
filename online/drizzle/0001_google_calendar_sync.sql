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
  CONSTRAINT "google_calendar_connections_provider_check" CHECK ("google_calendar_connections"."provider" = 'google'),
  CONSTRAINT "google_calendar_connections_status_check" CHECK ("google_calendar_connections"."status" in ('active', 'reauthorization_required', 'disconnected'))
);
--> statement-breakpoint
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id", "instructor_id") REFERENCES "public"."instructors"("organization_id", "id");
--> statement-breakpoint
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_authorized_by_user_id_fkey" FOREIGN KEY ("authorized_by_user_id") REFERENCES "public"."users"("id");
--> statement-breakpoint
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_organization_id_id_key" UNIQUE ("organization_id", "id");
--> statement-breakpoint
ALTER TABLE "google_calendar_connections" ADD CONSTRAINT "google_calendar_connections_organization_id_instructor_id_provider_key" UNIQUE ("organization_id", "instructor_id", "provider");
--> statement-breakpoint
CREATE INDEX "idx_google_calendar_connections_org_instructor_status" ON "google_calendar_connections" USING btree ("organization_id", "instructor_id", "status");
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
  CONSTRAINT "lesson_calendar_sync_desired_action_check" CHECK ("lesson_calendar_sync"."desired_action" in ('upsert', 'delete')),
  CONSTRAINT "lesson_calendar_sync_sync_status_check" CHECK ("lesson_calendar_sync"."sync_status" in ('pending', 'synced', 'failed')),
  CONSTRAINT "lesson_calendar_sync_attempt_count_check" CHECK ("lesson_calendar_sync"."attempt_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "lesson_calendar_sync" ADD CONSTRAINT "lesson_calendar_sync_organization_id_lesson_id_fkey" FOREIGN KEY ("organization_id", "lesson_id") REFERENCES "public"."lessons"("organization_id", "id");
--> statement-breakpoint
ALTER TABLE "lesson_calendar_sync" ADD CONSTRAINT "lesson_calendar_sync_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id", "instructor_id") REFERENCES "public"."instructors"("organization_id", "id");
--> statement-breakpoint
ALTER TABLE "lesson_calendar_sync" ADD CONSTRAINT "lesson_calendar_sync_organization_id_connection_id_fkey" FOREIGN KEY ("organization_id", "connection_id") REFERENCES "public"."google_calendar_connections"("organization_id", "id");
--> statement-breakpoint
ALTER TABLE "lesson_calendar_sync" ADD CONSTRAINT "lesson_calendar_sync_organization_id_lesson_id_connection_id_key" UNIQUE ("organization_id", "lesson_id", "connection_id");
--> statement-breakpoint
CREATE INDEX "idx_lesson_calendar_sync_pending" ON "lesson_calendar_sync" USING btree ("organization_id", "sync_status", "next_attempt_at");
