# Public school booking and embeddable widget

**Status:** Accepted product requirements; implementation not included in this PR.
**Date:** 2026-12-13

## Scope

Every school may have a public profile page on `motoinstructor.app` and an embeddable booking widget for the school's own website. Both entry points must use the same booking workflow and availability rules.

## Student booking request

The student can:
1. Open the school's public page or embedded widget.
2. Choose a training program.
3. Choose a school/branch or training location.
4. Choose a preferred instructor where the school exposes that choice.
5. Select a desired date and available time.
6. Provide their name and phone number; email is optional.
7. Submit a booking request.

The selected time is a requested time, not a confirmed reservation.

## Mandatory administrator confirmation

- Every online booking request requires explicit administrator review.
- There is no automatic booking confirmation mode.
- A newly submitted request has status `pending_confirmation`.
- An administrator reviews the request and either confirms or rejects it.
- Only an administrator-confirmed request becomes a confirmed lesson/booking in the school's schedule.
- Before confirmation, the requested slot is not considered reserved.
- The administrator must see scheduling conflicts before confirming. The system must prevent overlapping confirmed bookings for the same instructor/resource according to the school's scheduling rules.
- If another request or an existing lesson occupies the requested slot before review, the administrator must resolve the conflict (propose another time or reject); the system must not silently double-book.

## Request statuses

- `pending_confirmation` — submitted and awaiting administrator review.
- `confirmed` — explicitly confirmed by an administrator.
- `rejected` — rejected by an administrator.
- `cancelled` — cancelled after submission or confirmation, with actor and reason recorded where available.

A request must not be represented as a confirmed lesson while it is pending. Keep request lifecycle and lesson lifecycle distinct where required by the existing domain model.

## Administrator workflow

- New requests appear in the school's administrative workspace.
- The administrator can inspect the student's contact details, selected program/location, requested time and availability/conflict information.
- The administrator can confirm or reject the request.
- Confirmation creates or links the canonical school lesson/booking using existing organization and school tenant boundaries.
- The system records who made the decision and when.
- All reads and writes are scoped to the owning `organization_id`; school/branch access follows existing authorization rules.

## Public school page and website widget

- The public school profile contains school information and a booking entry point.
- The embeddable widget can be installed on a school's independently hosted website using a documented embed snippet.
- The widget is responsive and usable on mobile and desktop.
- The school can configure supported visual branding (at minimum logo and theme/accent color) without being able to alter security or booking rules.
- Public page and widget call the same server-side booking capability; neither maintains a separate booking implementation.
- Public endpoints expose only explicitly published school/program/location/instructor information and the minimum data needed to submit a request.
- Never expose private student data, internal schedule details, staff-only notes, or tenant records through public endpoints.
- Validate the school, program, location and instructor relationship server-side; do not trust identifiers supplied by the browser.
- Apply abuse controls (validation, rate limiting and bot/spam mitigation) to public request submission.

## Out of scope for this specification

- Automatic confirmation.
- Student self-service selection of a final confirmed appointment without administrator approval.
- Online payments or deposits.
- A student account requirement.
- Production database changes or deployment.

## Acceptance criteria

1. A request submitted from either public entry point is pending until an administrator acts.
2. No public flow can directly create a confirmed booking.
3. Administrators can review, confirm or reject requests within their organization.
4. Confirmation checks current availability and prevents double-booking.
5. Public page and widget use the same booking API and business rules.
6. Tenant isolation and existing role permissions are enforced server-side.
7. The widget is responsive and can be embedded on a third-party school website.
