# Booking contact and calendar notifications

**Status:** Accepted product requirements; implementation not included in this PR.
**Date:** 2026-12-13
**Related specification:** [Public school booking and embeddable widget](public-school-booking.md)

## Contact details collected from the student

- Student name is required.
- Phone number is required and is the primary contact channel.
- Email address is optional.
- The booking form must clearly mark email as optional; absence of email must not prevent submission.

## Communication workflow

### When an email address is provided

- Do not send a confirmation merely because the request was submitted.
- After an administrator confirms or rejects the request, send an email reflecting that decision.
- A confirmation email includes the confirmed date, time, duration, school/branch, location/address, program and relevant school contact details.
- A rejection email communicates that the requested time was not accepted. The school may contact the student separately to agree on another time.
- Email delivery failures must not undo or change the administrator's booking decision. Record delivery state and allow safe retry without sending duplicate messages.

### When no email address is provided

- The request remains fully usable and visible to the administrator.
- The administrator contacts the student using the supplied phone number: Telegram, Viber or a phone call.
- Do not claim that Instructor Pro automatically sends Telegram/Viber messages; messaging integrations are not part of this accepted scope.
- The administrator records the decision in Instructor Pro after communicating with the student.

## Add-to-calendar option

After an administrator confirms a booking, if the student supplied an email address, the confirmation email should provide a way to add the appointment to the student's calendar.

Initial supported delivery:
- Attach or link a standards-based `.ics` calendar event compatible with Google Calendar, Apple Calendar and Outlook.
- Provide a Google Calendar add-event link as a convenience.
- Calendar details include event title, start/end time, timezone, school/branch, training location/address, program and school contact details.

This is an opt-in import/add action by the student. It does not grant Instructor Pro access to the student's personal calendar and does not create an OAuth connection to that calendar.

## Changes and cancellations after confirmation

- If the administrator changes or cancels a confirmed booking, send an updated email when an email address exists.
- Provide an updated calendar event or replacement `.ics` attachment/link.
- An imported `.ics` event or a Google Calendar add-event link does not guarantee automatic updates to an event already added by the student. The email must make this limitation clear.
- Do not describe one-way Instructor Pro → Google Calendar synchronization used by the instructor app as synchronization with the student's personal calendar; these are separate features.

## Privacy and reliability

- Use the email address only for booking-related communication and applicable consent/legal requirements.
- Do not expose student contact information to public page visitors or other schools.
- Store only the minimum communication delivery metadata needed for audit/retry.
- Avoid logging message contents, personal contact data or calendar tokens unnecessarily.
- Sending notifications must be idempotent or deduplicated by booking, event type and revision.

## Out of scope

- Mandatory student email.
- Automatic Telegram or Viber messages.
- Calling or messaging the student automatically.
- Reading or writing the student's personal calendar through OAuth.
- Guaranteed live updates to third-party calendar events after the student imports them.

## Acceptance criteria

1. A booking request can be submitted without an email address.
2. Phone number remains required and visible to the authorized administrator.
3. No confirmation email is sent before the administrator's decision.
4. When email exists, the student receives the corresponding decision notification.
5. When email is absent, the administrator can use the phone number and manually communicate via Telegram, Viber or call.
6. Confirmed bookings with an email provide an `.ics` option and a Google Calendar add-event link.
7. Changing/cancelling a confirmed booking triggers an updated email when possible, while clearly stating calendar-import limitations.
8. Notification failures do not mutate booking state and retries do not create duplicate sends.
