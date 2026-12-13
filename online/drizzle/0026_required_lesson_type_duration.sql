-- Backfill existing lesson types, then require a positive duration for all future records.
UPDATE lesson_types
SET default_duration_minutes = 60
WHERE default_duration_minutes IS NULL;
--> statement-breakpoint
ALTER TABLE lesson_types
  ALTER COLUMN default_duration_minutes SET DEFAULT 60,
  ALTER COLUMN default_duration_minutes SET NOT NULL;
--> statement-breakpoint
ALTER TABLE lesson_types
  DROP CONSTRAINT IF EXISTS lesson_types_default_duration_minutes_check;
--> statement-breakpoint
ALTER TABLE lesson_types
  ADD CONSTRAINT lesson_types_default_duration_minutes_check
  CHECK (default_duration_minutes > 0);
