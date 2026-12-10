ALTER TABLE "weekly_schedules" DROP CONSTRAINT "weekly_schedules_slot_step_check";
--> statement-breakpoint
ALTER TABLE "weekly_schedules"
  ADD CONSTRAINT "weekly_schedules_slot_step_check"
  CHECK ("slot_step_minutes" IN (0, 15, 30, 60));
--> statement-breakpoint
ALTER TABLE "organization_weekly_schedules" DROP CONSTRAINT "organization_weekly_schedules_slot_step_check";
--> statement-breakpoint
ALTER TABLE "organization_weekly_schedules"
  ADD CONSTRAINT "organization_weekly_schedules_slot_step_check"
  CHECK ("slot_step_minutes" IN (0, 15, 30, 60));
