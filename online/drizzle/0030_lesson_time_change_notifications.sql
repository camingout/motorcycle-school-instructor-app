CREATE TABLE IF NOT EXISTS lesson_time_change_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  change_id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL,
  instructor_id uuid NOT NULL,
  student_id uuid NOT NULL,
  recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  changed_by_user_id uuid NOT NULL REFERENCES users(id),
  changed_by_role text NOT NULL CHECK (changed_by_role IN ('owner', 'admin', 'instructor')),
  previous_starts_at timestamptz NOT NULL,
  previous_ends_at timestamptz NOT NULL,
  new_starts_at timestamptz NOT NULL,
  new_ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT lesson_time_change_notifications_org_lesson_fkey
    FOREIGN KEY (organization_id, lesson_id) REFERENCES lessons(organization_id, id) ON DELETE CASCADE,
  CONSTRAINT lesson_time_change_notifications_org_instructor_fkey
    FOREIGN KEY (organization_id, instructor_id) REFERENCES instructors(organization_id, id) ON DELETE CASCADE,
  CONSTRAINT lesson_time_change_notifications_org_student_fkey
    FOREIGN KEY (organization_id, student_id) REFERENCES students(organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_lesson_time_change_notifications_recipient
  ON lesson_time_change_notifications (organization_id, recipient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lesson_time_change_notifications_unread
  ON lesson_time_change_notifications (organization_id, recipient_user_id, read_at, created_at DESC);
