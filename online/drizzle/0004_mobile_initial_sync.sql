CREATE TABLE schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  name text NOT NULL,
  color text NOT NULL DEFAULT '#64748B',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schools_organization_id_id_key UNIQUE (organization_id, id),
  CONSTRAINT schools_organization_id_name_key UNIQUE (organization_id, name)
);

ALTER TABLE lesson_types
  ADD COLUMN course_length integer,
  ADD CONSTRAINT lesson_types_course_length_check
    CHECK (course_length IS NULL OR course_length > 0);

ALTER TABLE student_courses
  ADD COLUMN paid_lessons integer NOT NULL DEFAULT 0,
  ADD COLUMN is_closed boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT student_courses_paid_lessons_check
    CHECK (paid_lessons >= 0 AND paid_lessons <= total_lessons);

ALTER TABLE lessons
  ADD COLUMN school_name_snapshot text,
  ADD COLUMN rent_amount numeric(12, 2),
  ADD CONSTRAINT lessons_rent_amount_check
    CHECK (rent_amount >= 0);

ALTER TABLE lessons DROP CONSTRAINT lessons_status_check;
ALTER TABLE lessons ADD CONSTRAINT lessons_status_check
  CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show', 'needs_confirmation'));

CREATE TABLE mobile_sync_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  instructor_id uuid NOT NULL,
  entity_type text NOT NULL,
  local_id text NOT NULL,
  remote_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mobile_sync_mappings_organization_id_instructor_id_fkey
    FOREIGN KEY (organization_id, instructor_id)
    REFERENCES instructors(organization_id, id),
  CONSTRAINT mobile_sync_mappings_entity_type_check
    CHECK (entity_type IN ('school', 'student', 'lesson_type', 'course_template', 'student_course', 'lesson', 'payment')),
  CONSTRAINT mobile_sync_mappings_local_id_check
    CHECK (length(local_id) BETWEEN 1 AND 200),
  CONSTRAINT mobile_sync_mappings_org_instructor_entity_local_key
    UNIQUE (organization_id, instructor_id, entity_type, local_id),
  CONSTRAINT mobile_sync_mappings_org_instructor_entity_remote_key
    UNIQUE (organization_id, instructor_id, entity_type, remote_id)
);
