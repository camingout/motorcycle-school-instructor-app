ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS public_contact_name text;

COMMENT ON COLUMN organizations.public_contact_name IS
  'Public contact person full name displayed on the school page.';
