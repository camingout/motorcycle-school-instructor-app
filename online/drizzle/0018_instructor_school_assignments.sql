CREATE TABLE instructor_school_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  instructor_id uuid NOT NULL,
  school_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT instructor_school_assignments_org_instructor_fkey
    FOREIGN KEY (organization_id, instructor_id)
    REFERENCES instructors (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT instructor_school_assignments_org_school_fkey
    FOREIGN KEY (organization_id, school_id)
    REFERENCES schools (organization_id, id) ON DELETE CASCADE,
  CONSTRAINT instructor_school_assignments_org_instructor_school_key
    UNIQUE (organization_id, instructor_id, school_id)
);

CREATE INDEX idx_instructor_school_assignments_instructor
  ON instructor_school_assignments (organization_id, instructor_id);

-- Preserve the access instructors currently have; administrators can narrow it later.
INSERT INTO instructor_school_assignments (organization_id, instructor_id, school_id)
SELECT i.organization_id, i.id, s.id
FROM instructors i
JOIN schools s ON s.organization_id = i.organization_id
WHERE i.is_active = true AND s.is_active = true
ON CONFLICT DO NOTHING;
