ALTER TABLE lesson_time_change_notifications
  ADD COLUMN IF NOT EXISTS acknowledged_at timestamptz,
  ADD COLUMN IF NOT EXISTS acknowledged_by_user_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lesson_time_change_notifications_acknowledged_by_fkey'
  ) THEN
    ALTER TABLE lesson_time_change_notifications
      ADD CONSTRAINT lesson_time_change_notifications_acknowledged_by_fkey
      FOREIGN KEY (acknowledged_by_user_id) REFERENCES users(id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_lesson_time_change_notifications_pending_ack
  ON lesson_time_change_notifications (organization_id, recipient_user_id, created_at DESC)
  WHERE acknowledged_at IS NULL;
