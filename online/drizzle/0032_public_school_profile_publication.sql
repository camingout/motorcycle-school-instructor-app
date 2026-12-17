ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS public_page_published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_booking_mode text NOT NULL DEFAULT 'none';

DO $
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'organizations'::regclass
      AND conname = 'organizations_public_booking_mode_check'
  ) THEN
    ALTER TABLE organizations
      ADD CONSTRAINT organizations_public_booking_mode_check
      CHECK (public_booking_mode IN ('none', 'header', 'inline'));
  END IF;
END $;

-- Preserve the previous public-page behavior for schools that already had
-- an enabled booking page and a published privacy policy.
UPDATE organizations
SET public_page_published = true,
    public_booking_mode = 'header'
WHERE public_slug IS NOT NULL
  AND public_booking_enabled = true
  AND public_privacy_policy_url IS NOT NULL
  AND deleted_at IS NULL;
