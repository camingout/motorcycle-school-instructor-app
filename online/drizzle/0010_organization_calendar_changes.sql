CREATE TABLE "organization_schedule_intervals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"weekly_schedule_id" uuid NOT NULL,
	"day_of_week" smallint NOT NULL,
	"interval_type" text NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_schedule_intervals_check" CHECK ("organization_schedule_intervals"."ends_at" > "organization_schedule_intervals"."starts_at"),
	CONSTRAINT "organization_schedule_intervals_day_of_week_check" CHECK ("organization_schedule_intervals"."day_of_week" between 0 and 6),
	CONSTRAINT "organization_schedule_intervals_interval_type_check" CHECK ("organization_schedule_intervals"."interval_type" in ('work', 'break'))
);
--> statement-breakpoint
CREATE TABLE "organization_weekly_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text DEFAULT 'Графік мотошколи' NOT NULL,
	"timezone" text DEFAULT 'Europe/Kyiv' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"effective_from" date DEFAULT CURRENT_DATE NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_weekly_schedules_organization_id_id_key" UNIQUE("organization_id","id")
);
--> statement-breakpoint
ALTER TABLE "organization_schedule_intervals" ADD CONSTRAINT "organization_schedule_intervals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_schedule_intervals" ADD CONSTRAINT "organization_schedule_intervals_organization_id_weekly_schedule_id_fkey" FOREIGN KEY ("organization_id","weekly_schedule_id") REFERENCES "public"."organization_weekly_schedules"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_weekly_schedules" ADD CONSTRAINT "organization_weekly_schedules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_organization_schedule_intervals_weekly_day" ON "organization_schedule_intervals" USING btree ("weekly_schedule_id","day_of_week");