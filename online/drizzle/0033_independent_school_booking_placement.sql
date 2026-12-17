ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS public_booking_header_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_booking_inline_enabled boolean NOT NULL DEFAULT false;
--> statement-breakpoint
-- Preserve the previous single-placement choice while allowing both placements
-- to be enabled independently from this migration onward.
UPDATE organizations
SET public_booking_header_enabled = public_booking_enabled AND public_booking_mode = 'header',
    public_booking_inline_enabled = public_booking_enabled AND public_booking_mode = 'inline';
--> statement-breakpoint
COMMENT ON COLUMN organizations.public_booking_header_enabled IS 'Whether the public school page shows a booking button in its header.';
--> statement-breakpoint
COMMENT ON COLUMN organizations.public_booking_inline_enabled IS 'Whether the public school page embeds the booking widget in the page body.';
