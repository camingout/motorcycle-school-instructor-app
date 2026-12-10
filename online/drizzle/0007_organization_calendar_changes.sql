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
  CONSTRAINT "instructor_calendar_proposals_org_id_id_key" UNIQUE("organization_id", "id"),
  CONSTRAINT "instructor_calendar_proposals_original_range_check" CHECK ("original_ends_at" > "original_starts_at"),
  CONSTRAINT "instructor_calendar_proposals_proposed_range_check" CHECK ("proposed_ends_at" > "proposed_starts_at"),
  CONSTRAINT "instructor_calendar_proposals_status_check" CHECK ("status" in ('pending', 'accepted', 'rejected', 'withdrawn', 'expired')),
  CONSTRAINT "instructor_calendar_proposals_version_check" CHECK ("version" > 0)
);
--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals"
  ADD CONSTRAINT "instructor_calendar_proposals_org_instructor_fkey"
  FOREIGN KEY ("organization_id", "instructor_id")
  REFERENCES "public"."instructors"("organization_id", "id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;
--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals"
  ADD CONSTRAINT "instructor_calendar_proposals_org_lesson_fkey"
  FOREIGN KEY ("organization_id", "lesson_id")
  REFERENCES "public"."lessons"("organization_id", "id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;
--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals"
  ADD CONSTRAINT "instructor_calendar_proposals_created_by_user_fkey"
  FOREIGN KEY ("created_by_user_id")
  REFERENCES "public"."users"("id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;
--> statement-breakpoint
ALTER TABLE "instructor_calendar_proposals"
  ADD CONSTRAINT "instructor_calendar_proposals_resolved_by_user_fkey"
  FOREIGN KEY ("resolved_by_user_id")
  REFERENCES "public"."users"("id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;
--> statement-breakpoint
CREATE INDEX "idx_instructor_calendar_proposals_org_status_start"
  ON "instructor_calendar_proposals" USING btree ("organization_id", "status", "proposed_starts_at");
--> statement-breakpoint
CREATE INDEX "idx_instructor_calendar_proposals_instructor_updated"
  ON "instructor_calendar_proposals" USING btree ("organization_id", "instructor_id", "updated_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_instructor_calendar_proposals_pending_lesson"
  ON "instructor_calendar_proposals" USING btree ("organization_id", "lesson_id")
  WHERE "status" = 'pending';
