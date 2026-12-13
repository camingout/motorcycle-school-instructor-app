ALTER TABLE booking_requests DROP CONSTRAINT IF EXISTS booking_requests_duration_minutes_check;
ALTER TABLE booking_requests ADD CONSTRAINT booking_requests_duration_minutes_check CHECK (duration_minutes > 0);
