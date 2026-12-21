ALTER TABLE school_creation_access
  ADD COLUMN revoked_at timestamptz NULL,
  ADD COLUMN revoked_by_user_id uuid NULL REFERENCES users(id);
--> statement-breakpoint
ALTER TABLE school_creation_access DROP CONSTRAINT IF EXISTS school_creation_access_status_check;
--> statement-breakpoint
ALTER TABLE school_creation_access ADD CONSTRAINT school_creation_access_status_check
  CHECK (status IN ('pending', 'approved', 'consumed', 'revoked'));
--> statement-breakpoint
ALTER TABLE school_creation_access DROP CONSTRAINT IF EXISTS school_creation_access_approval_metadata_check;
--> statement-breakpoint
ALTER TABLE school_creation_access ADD CONSTRAINT school_creation_access_approval_metadata_check CHECK (
  (status = 'pending' AND approved_at IS NULL AND approved_by_user_id IS NULL AND consumed_at IS NULL AND organization_id IS NULL AND revoked_at IS NULL AND revoked_by_user_id IS NULL)
  OR (status = 'approved' AND approved_at IS NOT NULL AND approved_by_user_id IS NOT NULL AND consumed_at IS NULL AND organization_id IS NULL AND revoked_at IS NULL AND revoked_by_user_id IS NULL)
  OR (status = 'consumed' AND approved_at IS NOT NULL AND approved_by_user_id IS NOT NULL AND consumed_at IS NOT NULL AND organization_id IS NOT NULL AND revoked_at IS NULL AND revoked_by_user_id IS NULL)
  OR (status = 'revoked' AND approved_at IS NULL AND approved_by_user_id IS NULL AND consumed_at IS NULL AND organization_id IS NULL AND revoked_at IS NOT NULL AND revoked_by_user_id IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE platform_admin_audit_logs DROP CONSTRAINT IF EXISTS platform_admin_audit_logs_action_check;
--> statement-breakpoint
ALTER TABLE platform_admin_audit_logs ADD CONSTRAINT platform_admin_audit_logs_action_check
  CHECK (action IN ('admin_granted', 'admin_role_changed', 'admin_revoked', 'super_admin_bootstrapped', 'admin_login', 'school_creation_access_requested', 'school_creation_access_approved', 'school_creation_access_revoked', 'school_created'));
