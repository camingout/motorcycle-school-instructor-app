CREATE TABLE instructor_school_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  instructor_id uuid NOT NULL,
  school_id uuid NOT NULL,
  color text NOT NULL DEFAULT '#64748B',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT instructor_school_preferences_organization_id_instructor_id_fkey
    FOREIGN KEY (organization_id, instructor_id)
    REFERENCES instructors (organization_id, id),
  CONSTRAINT instructor_school_preferences_organization_id_school_id_fkey
    FOREIGN KEY (organization_id, school_id)
    REFERENCES schools (organization_id, id),
  CONSTRAINT instructor_school_preferences_org_instructor_school_key
    UNIQUE (organization_id, instructor_id, school_id),
  CONSTRAINT instructor_school_preferences_color_check
    CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE INDEX idx_instructor_school_preferences_instructor
  ON instructor_school_preferences (organization_id, instructor_id);

ALTER TABLE lessons
  ADD COLUMN school_id_snapshot uuid,
  ADD COLUMN school_color_snapshot text;

ALTER TABLE lessons
  ADD CONSTRAINT lessons_organization_id_school_id_snapshot_fkey
  FOREIGN KEY (organization_id, school_id_snapshot)
  REFERENCES schools (organization_id, id);

ALTER TABLE lessons
  ADD CONSTRAINT lessons_school_color_snapshot_check
  CHECK (school_color_snapshot IS NULL OR school_color_snapshot ~ '^#[0-9A-Fa-f]{6}$');
