-- Store the duration of one lesson independently on each course template.
ALTER TABLE course_templates
  ADD COLUMN duration_minutes integer NOT NULL DEFAULT 60;

-- Preserve the previous behavior for courses linked to a lesson type.
UPDATE course_templates AS ct
SET duration_minutes = COALESCE(lt.default_duration_minutes, 60)
FROM lesson_types AS lt
WHERE lt.organization_id = ct.organization_id
  AND lt.id = ct.lesson_type_id;

ALTER TABLE course_templates
  ADD CONSTRAINT course_templates_duration_minutes_check
  CHECK (duration_minutes > 0);
