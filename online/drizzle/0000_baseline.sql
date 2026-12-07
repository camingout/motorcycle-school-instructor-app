-- Baseline marker: verify the pre-existing schema; never recreate production tables.
DO $baseline$
DECLARE
  missing_tables text[];
BEGIN
  SELECT array_agg(required.table_name ORDER BY required.table_name)
    INTO missing_tables
  FROM unnest(ARRAY['organizations', 'users', 'organization_members', 'instructors', 'organization_invites', 'students', 'lesson_types', 'course_templates', 'student_courses', 'lessons', 'payments', 'weekly_schedules', 'schedule_intervals', 'schedule_overrides', 'schedule_override_intervals', 'booking_requests', 'audit_logs', 'sync_records', 'schema_migrations']) AS required(table_name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.tables AS actual
    WHERE actual.table_schema = 'public'
      AND actual.table_type = 'BASE TABLE'
      AND actual.table_name = required.table_name
  );

  IF missing_tables IS NOT NULL THEN
    RAISE EXCEPTION 'Drizzle baseline requires the existing 19-table schema. Missing: %',
      array_to_string(missing_tables, ', ');
  END IF;
END
$baseline$;
