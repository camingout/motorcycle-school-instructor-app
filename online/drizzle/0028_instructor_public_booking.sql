-- Enable per-instructor visibility in the public school booking flow.
ALTER TABLE instructors
  ADD COLUMN public_booking_enabled boolean NOT NULL DEFAULT false;
