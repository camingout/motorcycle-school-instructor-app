CREATE TABLE IF NOT EXISTS school_creation_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz NULL,
  approved_by_user_id uuid NULL REFERENCES users(id),
  consumed_at timestamptz NULL,
  organization_id uuid NULL REFERENCES organizations(id),
  CONSTRAINT school_creation_access_status_check CHECK (status IN ('pending', 'approved', 'consumed')),
  CONSTRAINT school_creation_access_approval_metadata_check CHECK (
    (status = 'pending' AND approved_at IS NULL AND approved_by_user_id IS NULL AND consumed_at IS NULL AND organization_id IS NULL)
    OR (status = 'approved' AND approved_at IS NOT NULL AND approved_by_user_id IS NOT NULL AND consumed_at IS NULL AND organization_id IS NULL)
    OR (status = 'consumed' AND approved_at IS NOT NULL AND approved_by_user_id IS NOT NULL AND consumed_at IS NOT NULL AND organization_id IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_school_creation_access_status_requested ON school_creation_access(status, requested_at);
--> statement-breakpoint
ALTER TABLE platform_admin_audit_logs DROP CONSTRAINT IF EXISTS platform_admin_audit_logs_action_check;
--> statement-breakpoint
ALTER TABLE platform_admin_audit_logs ADD CONSTRAINT platform_admin_audit_logs_action_check CHECK (action IN ('admin_granted', 'admin_role_changed', 'admin_revoked', 'super_admin_bootstrapped', 'admin_login', 'school_creation_access_requested', 'school_creation_access_approved', 'school_created'));
