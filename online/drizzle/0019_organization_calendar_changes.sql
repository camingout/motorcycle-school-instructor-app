CREATE TABLE "instructor_school_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"school_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instructor_school_assignments_org_instructor_school_key" UNIQUE("organization_id","instructor_id","school_id")
);
--> statement-breakpoint
ALTER TABLE "instructor_school_assignments" ADD CONSTRAINT "instructor_school_assignments_org_instructor_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instructor_school_assignments" ADD CONSTRAINT "instructor_school_assignments_org_school_fkey" FOREIGN KEY ("organization_id","school_id") REFERENCES "public"."schools"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_instructor_school_assignments_instructor" ON "instructor_school_assignments" USING btree ("organization_id","instructor_id");