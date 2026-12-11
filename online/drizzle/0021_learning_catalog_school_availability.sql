-- School availability for organization-owned learning catalog records.
-- Catalog records remain shared and canonical at organization scope. These rows only
-- control where a record can be selected for a new lesson/course assignment.
-- Existing active catalog entries are backfilled to every active school so the
-- migration preserves the previous organization-wide availability behavior.
-- Removing an availability row never deletes historical lessons or student courses.

CREATE TABLE lesson_type_school_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  lesson_type_id uuid NOT NULL,
  school_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lesson_type_school_availability_org_type_fkey
    FOREIGN KEY (organization_id, lesson_type_id)
    REFERENCES lesson_types (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT lesson_type_school_availability_org_school_fkey
    FOREIGN KEY (organization_id, school_id)
    REFERENCES schools (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT lesson_type_school_availability_org_type_school_key
    UNIQUE (organization_id, lesson_type_id, school_id)
);

CREATE INDEX idx_lesson_type_school_availability_school
  ON lesson_type_school_availability (organization_id, school_id);

COMMENT ON TABLE lesson_type_school_availability IS
  'Explicit school availability for organization-shared one-off lesson types; deleting an association does not delete lesson history.';
COMMENT ON COLUMN lesson_type_school_availability.id IS
  'Stable primary key for this availability association; it is not the catalog item ID.';
COMMENT ON COLUMN lesson_type_school_availability.created_at IS
  'Timestamp when this school availability association was created.';
COMMENT ON COLUMN lesson_type_school_availability.organization_id IS
  'Tenant boundary shared by the lesson type and school.';
COMMENT ON COLUMN lesson_type_school_availability.lesson_type_id IS
  'Canonical organization-owned lesson type; never duplicated per school.';
COMMENT ON COLUMN lesson_type_school_availability.school_id IS
  'School/branch where this lesson type may be selected for new lessons.';

CREATE TABLE course_template_school_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  course_template_id uuid NOT NULL,
  school_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT course_template_school_availability_org_template_fkey
    FOREIGN KEY (organization_id, course_template_id)
    REFERENCES course_templates (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT course_template_school_availability_org_school_fkey
    FOREIGN KEY (organization_id, school_id)
    REFERENCES schools (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT course_template_school_availability_org_template_school_key
    UNIQUE (organization_id, course_template_id, school_id)
);

CREATE INDEX idx_course_template_school_availability_school
  ON course_template_school_availability (organization_id, school_id);

COMMENT ON TABLE course_template_school_availability IS
  'Explicit school availability for organization-shared course templates; deleting an association does not delete assigned student courses.';
COMMENT ON COLUMN course_template_school_availability.id IS
  'Stable primary key for this availability association; it is not the course template ID.';
COMMENT ON COLUMN course_template_school_availability.created_at IS
  'Timestamp when this school availability association was created.';
COMMENT ON COLUMN course_template_school_availability.organization_id IS
  'Tenant boundary shared by the course template and school.';
COMMENT ON COLUMN course_template_school_availability.course_template_id IS
  'Canonical organization-owned course template; never duplicated per school.';
COMMENT ON COLUMN course_template_school_availability.school_id IS
  'School/branch where this course template may be selected for new assignments.';

INSERT INTO lesson_type_school_availability (organization_id, lesson_type_id, school_id)
SELECT lt.organization_id, lt.id, s.id
FROM lesson_types lt
JOIN schools s ON s.organization_id = lt.organization_id AND s.is_active = true
WHERE lt.is_active = true
ON CONFLICT (organization_id, lesson_type_id, school_id) DO NOTHING;

INSERT INTO course_template_school_availability (organization_id, course_template_id, school_id)
SELECT ct.organization_id, ct.id, s.id
FROM course_templates ct
JOIN schools s ON s.organization_id = ct.organization_id AND s.is_active = true
WHERE ct.is_active = true
ON CONFLICT (organization_id, course_template_id, school_id) DO NOTHING;
