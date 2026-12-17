ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS public_instagram text;

COMMENT ON COLUMN organizations.public_instagram IS
  'Public Instagram username or profile URL displayed on the school page.';
