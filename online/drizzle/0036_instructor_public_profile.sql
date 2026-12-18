ALTER TABLE instructors
  ADD COLUMN IF NOT EXISTS public_name text,
  ADD COLUMN IF NOT EXISTS public_instagram text;

COMMENT ON COLUMN instructors.public_name IS
  'Public instructor name displayed on published school profiles.';
COMMENT ON COLUMN instructors.public_instagram IS
  'Public instructor Instagram profile displayed on published school profiles.';
