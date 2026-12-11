ALTER TABLE schools
  ADD COLUMN is_main boolean NOT NULL DEFAULT false;

-- Preserve the current deterministic convention for existing organizations:
-- their oldest school becomes the main school exactly once.
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY organization_id ORDER BY created_at ASC, id ASC
  ) AS position
  FROM schools
)
UPDATE schools
SET is_main = true
FROM ranked
WHERE schools.id = ranked.id AND ranked.position = 1;

CREATE UNIQUE INDEX schools_one_main_per_org_idx
  ON schools (organization_id)
  WHERE is_main = true;
