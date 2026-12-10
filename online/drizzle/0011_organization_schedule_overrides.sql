CREATE TABLE "organization_schedule_overrides" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "override_date" date NOT NULL,
  "is_working_day" boolean NOT NULL,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_schedule_overrides_organization_id_id_key" UNIQUE("organization_id","id"),
  CONSTRAINT "organization_schedule_overrides_org_date_key" UNIQUE("organization_id","override_date")
);
--> statement-breakpoint
CREATE TABLE "organization_schedule_override_intervals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "schedule_override_id" uuid NOT NULL,
  "interval_type" text NOT NULL,
  "starts_at" time NOT NULL,
  "ends_at" time NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organization_schedule_override_intervals_check" CHECK ("ends_at" > "starts_at"),
  CONSTRAINT "organization_schedule_override_intervals_type_check" CHECK ("interval_type" in ('work', 'break'))
);
--> statement-breakpoint
ALTER TABLE "organization_schedule_overrides" ADD CONSTRAINT "organization_schedule_overrides_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_schedule_override_intervals" ADD CONSTRAINT "organization_schedule_override_intervals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "organization_schedule_override_intervals" ADD CONSTRAINT "organization_schedule_override_intervals_org_override_fkey" FOREIGN KEY ("organization_id","schedule_override_id") REFERENCES "public"."organization_schedule_overrides"("organization_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "idx_organization_schedule_overrides_date" ON "organization_schedule_overrides" USING btree ("organization_id","override_date");
