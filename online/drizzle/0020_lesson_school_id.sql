-- Canonical school/branch FK for each lesson.
-- Keep nullable while historical rows are backfilled and ambiguous matches are reviewed.
ALTER TABLE lessons ADD COLUMN school_id uuid;

-- Preserve tenant isolation at the database layer: a lesson can only reference
-- a school belonging to the same organization.
ALTER TABLE lessons
  ADD CONSTRAINT lessons_organization_id_school_id_fkey
  FOREIGN KEY (organization_id, school_id)
  REFERENCES schools (organization_id, id);

-- First use the existing, tenant-valid school ID snapshot.
UPDATE lessons AS l
SET school_id = l.school_id_snapshot
WHERE l.school_id IS NULL
  AND l.school_id_snapshot IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM schools AS s
    WHERE s.organization_id = l.organization_id
      AND s.id = l.school_id_snapshot
  );

-- Then backfill only when the historical name maps to exactly one school
-- within that organization. Ambiguous or missing matches remain NULL.
WITH unique_name_matches AS (
  SELECT l.id AS lesson_id, (array_agg(s.id))[1] AS school_id
  FROM lessons AS l
  JOIN schools AS s
    ON s.organization_id = l.organization_id
   AND s.name = l.school_name_snapshot
  WHERE l.school_id IS NULL
    AND l.school_name_snapshot IS NOT NULL
  GROUP BY l.id
  HAVING COUNT(*) = 1
)
UPDATE lessons AS l
SET school_id = matches.school_id
FROM unique_name_matches AS matches
WHERE l.id = matches.lesson_id;

CREATE INDEX idx_lessons_org_school_start
  ON lessons (organization_id, school_id, starts_at);

COMMENT ON COLUMN lessons.school_id IS
  'Canonical school/branch location for this lesson. Must reference a school in the same organization; NULL is temporarily allowed only while legacy rows are backfilled and reviewed.';
COMMENT ON COLUMN lessons.school_id_snapshot IS
  'Legacy school ID snapshot retained for migration/backfill compatibility; new application code must use school_id.';
COMMENT ON COLUMN lessons.school_name_snapshot IS
  'Historical display name of the school at scheduling time; not an authorization key.';
COMMENT ON COLUMN lessons.school_color_snapshot IS
  'Historical display color of the school at scheduling time; not an identifier or authorization value.';
