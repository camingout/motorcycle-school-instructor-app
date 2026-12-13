-- Public school profiles and public booking requests.
ALTER TABLE organizations
  ADD COLUMN public_slug text,
  ADD COLUMN public_booking_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN public_description text,
  ADD COLUMN public_phone text,
  ADD COLUMN public_email text,
  ADD COLUMN public_privacy_policy_url text,
  ADD COLUMN public_accent_color text NOT NULL DEFAULT '#2563eb',
  ADD COLUMN public_theme text NOT NULL DEFAULT 'system';
--> statement-breakpoint
COMMENT ON COLUMN organizations.public_slug IS 'Unique public URL slug. NULL until configured by an owner.';
COMMENT ON COLUMN organizations.public_booking_enabled IS 'Enables the public school profile and booking entry points.';
COMMENT ON COLUMN organizations.public_description IS 'Public-facing school description; never use private organization notes.';
COMMENT ON COLUMN organizations.public_phone IS 'Public contact phone displayed on the school profile.';
COMMENT ON COLUMN organizations.public_email IS 'Public contact email displayed on the school profile.';
COMMENT ON COLUMN organizations.public_privacy_policy_url IS 'Public privacy policy URL required for booking consent.';
COMMENT ON COLUMN organizations.public_accent_color IS 'Validated six-digit hex accent color for the public booking UI.';
COMMENT ON COLUMN organizations.public_theme IS 'Public widget theme: system, light, or dark.';
--> statement-breakpoint
CREATE UNIQUE INDEX organizations_public_slug_unique_idx ON organizations(public_slug) WHERE public_slug IS NOT NULL;
--> statement-breakpoint
ALTER TABLE organizations ADD CONSTRAINT organizations_public_accent_color_check CHECK (public_accent_color ~ '^#[0-9A-Fa-f]{6}$');
--> statement-breakpoint
ALTER TABLE organizations ADD CONSTRAINT organizations_public_theme_check CHECK (public_theme IN ('system', 'light', 'dark'));
--> statement-breakpoint
ALTER TABLE schools ADD COLUMN address text;
--> statement-breakpoint
COMMENT ON COLUMN schools.address IS 'Public-facing physical address for this school location; exposed only when its organization profile is published.';
--> statement-breakpoint
ALTER TABLE lesson_types ADD COLUMN public_booking_enabled boolean NOT NULL DEFAULT false;
--> statement-breakpoint
COMMENT ON COLUMN lesson_types.public_booking_enabled IS 'Whether this active one-off lesson type may be selected in public booking.';
--> statement-breakpoint
ALTER TABLE course_templates ADD COLUMN public_booking_enabled boolean NOT NULL DEFAULT false;
--> statement-breakpoint
COMMENT ON COLUMN course_templates.public_booking_enabled IS 'Whether this active course template may be selected in public booking.';
--> statement-breakpoint
ALTER TABLE booking_requests
  ADD COLUMN school_id uuid,
  ADD COLUMN lesson_type_id uuid,
  ADD COLUMN course_template_id uuid,
  ADD COLUMN item_type text NOT NULL DEFAULT 'lesson',
  ADD COLUMN item_name_snapshot text,
  ADD COLUMN price_amount numeric(12,2),
  ADD COLUMN currency char(3) NOT NULL DEFAULT 'UAH',
  ADD COLUMN privacy_consent_at timestamptz;
--> statement-breakpoint
COMMENT ON COLUMN booking_requests.school_id IS 'Selected school/branch; scoped to the same organization.';
COMMENT ON COLUMN booking_requests.lesson_type_id IS 'Selected one-off lesson type, when item_type is lesson.';
COMMENT ON COLUMN booking_requests.course_template_id IS 'Selected course template, when item_type is course.';
COMMENT ON COLUMN booking_requests.item_type IS 'Public catalogue item type: lesson or course.';
COMMENT ON COLUMN booking_requests.item_name_snapshot IS 'Selected public catalogue name captured at request time.';
COMMENT ON COLUMN booking_requests.price_amount IS 'Published price snapshot captured when the request was submitted.';
COMMENT ON COLUMN booking_requests.currency IS 'Currency code for the captured public price.';
COMMENT ON COLUMN booking_requests.privacy_consent_at IS 'Timestamp when the student explicitly consented to personal-data processing.';
--> statement-breakpoint
ALTER TABLE booking_requests ALTER COLUMN status SET DEFAULT 'pending_confirmation';
--> statement-breakpoint
ALTER TABLE booking_requests DROP CONSTRAINT IF EXISTS booking_requests_status_check;
--> statement-breakpoint
UPDATE booking_requests SET status = 'pending_confirmation' WHERE status = 'pending';
--> statement-breakpoint
ALTER TABLE booking_requests ADD CONSTRAINT booking_requests_status_check CHECK (status IN ('pending_confirmation', 'confirmed', 'rejected', 'cancelled', 'expired'));
--> statement-breakpoint
ALTER TABLE booking_requests ADD CONSTRAINT booking_requests_item_type_check CHECK (item_type IN ('lesson', 'course'));
--> statement-breakpoint
ALTER TABLE booking_requests ADD CONSTRAINT booking_requests_price_amount_check CHECK (price_amount IS NULL OR price_amount >= 0);
--> statement-breakpoint
ALTER TABLE booking_requests ADD CONSTRAINT booking_requests_school_fk FOREIGN KEY (organization_id, school_id) REFERENCES schools(organization_id, id);
--> statement-breakpoint
ALTER TABLE booking_requests ADD CONSTRAINT booking_requests_lesson_type_fk FOREIGN KEY (organization_id, lesson_type_id) REFERENCES lesson_types(organization_id, id);
--> statement-breakpoint
ALTER TABLE booking_requests ADD CONSTRAINT booking_requests_course_template_fk FOREIGN KEY (organization_id, course_template_id) REFERENCES course_templates(organization_id, id);
--> statement-breakpoint
CREATE INDEX booking_requests_org_school_start_idx ON booking_requests(organization_id, school_id, starts_at);
