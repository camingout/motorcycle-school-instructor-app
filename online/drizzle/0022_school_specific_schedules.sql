-- Add per-school operational schedules while retaining NULL-scoped organization showcase schedules.
ALTER TABLE public.organization_weekly_schedules
  ADD COLUMN school_id uuid;
--> statement-breakpoint

ALTER TABLE public.organization_weekly_schedules
  ADD CONSTRAINT organization_weekly_schedules_org_school_fkey
  FOREIGN KEY (organization_id, school_id)
  REFERENCES public.schools (organization_id, id)
  ON DELETE CASCADE;
--> statement-breakpoint

CREATE INDEX idx_organization_weekly_schedules_school_active
  ON public.organization_weekly_schedules (organization_id, school_id, is_active, effective_from);
--> statement-breakpoint

ALTER TABLE public.organization_schedule_overrides
  ADD COLUMN school_id uuid;
--> statement-breakpoint

ALTER TABLE public.organization_schedule_overrides
  DROP CONSTRAINT IF EXISTS organization_schedule_overrides_org_date_key;
--> statement-breakpoint

ALTER TABLE public.organization_schedule_overrides
  ADD CONSTRAINT organization_schedule_overrides_org_school_fkey
  FOREIGN KEY (organization_id, school_id)
  REFERENCES public.schools (organization_id, id)
  ON DELETE CASCADE;
--> statement-breakpoint

CREATE UNIQUE INDEX organization_schedule_overrides_org_date_showcase_key
  ON public.organization_schedule_overrides (organization_id, override_date)
  WHERE school_id IS NULL;
--> statement-breakpoint

CREATE UNIQUE INDEX organization_schedule_overrides_org_school_date_key
  ON public.organization_schedule_overrides (organization_id, school_id, override_date)
  WHERE school_id IS NOT NULL;
--> statement-breakpoint

CREATE INDEX idx_organization_schedule_overrides_school_date
  ON public.organization_schedule_overrides (organization_id, school_id, override_date);
--> statement-breakpoint

COMMENT ON COLUMN public.organization_weekly_schedules.school_id IS
  'NULL identifies the organization showcase schedule; a non-NULL UUID identifies the independent operational weekly schedule of exactly one school in the same organization. Created and maintained by organization owners/admins. Existing NULL rows are retained as showcase data; school rows are initialized from the showcase during this migration. Deleting a school cascades its operational schedule, while deactivation preserves history.';
COMMENT ON CONSTRAINT organization_weekly_schedules_org_school_fkey ON public.organization_weekly_schedules IS
  'Tenant-safe relationship: a schedule may reference only a school belonging to the same organization. NULL school_id is reserved for the organization showcase.';
COMMENT ON INDEX public.idx_organization_weekly_schedules_school_active IS
  'Supports loading the latest active weekly schedule for either the organization showcase (NULL school_id) or a specific school.';
COMMENT ON COLUMN public.organization_schedule_overrides.school_id IS
  'NULL identifies an organization showcase date exception; a non-NULL UUID identifies an exception for one school. Date uniqueness is scoped separately to the showcase or each school. Existing NULL exceptions are retained as showcase data and copied to active schools during this migration. Deleting a school cascades its operational exceptions; deactivation preserves history.';
COMMENT ON CONSTRAINT organization_schedule_overrides_org_school_fkey ON public.organization_schedule_overrides IS
  'Tenant-safe relationship: an exception may reference only a school belonging to the same organization. NULL school_id is reserved for the organization showcase.';
COMMENT ON INDEX public.organization_schedule_overrides_org_date_showcase_key IS
  'Ensures one showcase exception per organization and date when school_id is NULL.';
COMMENT ON INDEX public.organization_schedule_overrides_org_school_date_key IS
  'Ensures one exception per school and date for operational school schedules.';
COMMENT ON INDEX public.idx_organization_schedule_overrides_school_date IS
  'Supports loading date exceptions for a selected school or the organization showcase.';
--> statement-breakpoint

-- Preserve current operating hours: each active school receives an independent copy
-- of the latest active organization schedule and all existing showcase date exceptions.
--> statement-breakpoint
DO $$
DECLARE
  school_row record;
  source_schedule record;
  new_schedule_id uuid;
  source_override record;
  new_override_id uuid;
BEGIN
  FOR school_row IN
    SELECT id, organization_id, name
    FROM public.schools
    WHERE is_active = true
    ORDER BY organization_id, created_at, id
  LOOP
    SELECT *
      INTO source_schedule
    FROM public.organization_weekly_schedules
    WHERE organization_id = school_row.organization_id
      AND school_id IS NULL
      AND is_active = true
    ORDER BY effective_from DESC, created_at DESC
    LIMIT 1;

    IF FOUND THEN
      new_schedule_id := gen_random_uuid();
      INSERT INTO public.organization_weekly_schedules (
        id, organization_id, school_id, name, timezone, slot_step_minutes,
        is_active, effective_from, created_at, updated_at
      ) VALUES (
        new_schedule_id, school_row.organization_id, school_row.id,
        'Графік — ' || school_row.name, source_schedule.timezone,
        source_schedule.slot_step_minutes, true, source_schedule.effective_from,
        now(), now()
      );

      INSERT INTO public.organization_schedule_intervals (
        id, organization_id, weekly_schedule_id, day_of_week,
        interval_type, starts_at, ends_at, created_at
      )
      SELECT gen_random_uuid(), organization_id, new_schedule_id, day_of_week,
             interval_type, starts_at, ends_at, now()
      FROM public.organization_schedule_intervals
      WHERE organization_id = school_row.organization_id
        AND weekly_schedule_id = source_schedule.id;
    END IF;

    FOR source_override IN
      SELECT *
      FROM public.organization_schedule_overrides
      WHERE organization_id = school_row.organization_id
        AND school_id IS NULL
      ORDER BY override_date
    LOOP
      new_override_id := gen_random_uuid();
      INSERT INTO public.organization_schedule_overrides (
        id, organization_id, school_id, override_date, is_working_day,
        note, created_at, updated_at
      ) VALUES (
        new_override_id, school_row.organization_id, school_row.id,
        source_override.override_date, source_override.is_working_day,
        source_override.note, now(), now()
      );

      INSERT INTO public.organization_schedule_override_intervals (
        id, organization_id, schedule_override_id, interval_type,
        starts_at, ends_at, created_at
      )
      SELECT gen_random_uuid(), organization_id, new_override_id, interval_type,
             starts_at, ends_at, now()
      FROM public.organization_schedule_override_intervals
      WHERE organization_id = school_row.organization_id
        AND schedule_override_id = source_override.id;
    END LOOP;
  END LOOP;
END $$;
