CREATE TABLE IF NOT EXISTS platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES users(id),
  email text NOT NULL,
  role text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_by_user_id uuid NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz NULL,
  CONSTRAINT platform_admins_role_check CHECK (role IN ('super_admin', 'admin', 'support', 'viewer')),
  CONSTRAINT platform_admins_status_check CHECK (status IN ('active', 'revoked')),
  CONSTRAINT platform_admins_super_admin_immutable_check CHECK (role <> 'super_admin' OR status = 'active')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS platform_admins_user_id_key ON platform_admins(user_id) WHERE user_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS platform_admins_email_key ON platform_admins(lower(email));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS platform_admins_single_super_admin_idx ON platform_admins(role) WHERE role = 'super_admin' AND status = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_platform_admins_status_role ON platform_admins(status, role);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS platform_admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES users(id),
  target_user_id uuid NULL REFERENCES users(id),
  target_email text NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_admin_audit_logs_action_check CHECK (action IN ('admin_granted', 'admin_role_changed', 'admin_revoked', 'super_admin_bootstrapped', 'admin_login'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_platform_admin_audit_created ON platform_admin_audit_logs(created_at DESC);
--> statement-breakpoint
