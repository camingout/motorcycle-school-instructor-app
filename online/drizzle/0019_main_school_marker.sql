ALTER TABLE schools
  ADD COLUMN is_main boolean NOT NULL DEFAULT false;

-- Preserve the current deterministic convention for existing organizations:
-- their oldest active school becomes the main school; if all are inactive, the oldest record is retained as main.
WITH ranked AS (
  SELECT id, row_number() OVER (
    PARTITION BY organization_id ORDER BY is_active DESC, created_at ASC, id ASC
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

COMMENT ON TABLE schools IS
  'Physical school locations (main school and branches) within an organization tenant. Students and course catalogs belong to the organization, not to an individual school.';
COMMENT ON COLUMN schools.id IS
  'Stable UUID identifying this school or branch.';
COMMENT ON COLUMN schools.organization_id IS
  'Organization tenant that owns this school/branch; all referenced data must belong to the same organization.';
COMMENT ON COLUMN schools.name IS
  'Display name of the location. The organization name remains canonical; branch names are presented as organization plus branch subname.';
COMMENT ON COLUMN schools.color IS
  'Hex color used only as a visual indicator in calendars and lists; never an identifier or authorization attribute.';
COMMENT ON COLUMN schools.is_active IS
  'Whether this location is available for new scheduling. Existing historical lesson references must be preserved when deactivated.';
COMMENT ON COLUMN schools.is_main IS
  'True for the single canonical main school in an organization. A partial unique index permits at most one main school per organization.';
COMMENT ON COLUMN schools.created_at IS
  'Timestamp when the school/branch record was created; used for audit and deterministic legacy bootstrap only.';
COMMENT ON COLUMN schools.updated_at IS
  'Timestamp of the most recent update to this school/branch record.';
