# Public school booking and embeddable widget

**Status:** Accepted product requirements; implementation not included in this PR.
**Date:** 2026-12-13

## Scope

Every school may have a public profile page on `motoinstructor.app` and an embeddable booking widget for the school's own website. Both entry points must use the same booking workflow, shared UI components and availability rules.

The booking experience has two presentation modes:
- **Modal mode:** opened by the school's `Записатися` button.
- **Embedded mode:** rendered inline wherever the school places the embed code on its own website.

These are not separate booking implementations. They must share the same service catalogue, three-step flow, validation, availability calculation, request submission and confirmation lifecycle. Only the outer presentation container differs. The same screen designs and interaction patterns apply in both modes; layout adapts responsively to the available width.

## Student booking flow

The approved booking flow consists of three screens, followed by a simple submission-success state.

### Screen 1 — Choose a service or course

- Show two expanded columns/cards side by side on desktop:
  - **Разові заняття** — individual lessons.
  - **Навчальні курси** — published training courses/programs.
- Both columns are visible immediately; do not require an extra “Choose” action, accordion expansion or category-selection step.
- Each service/course is a full-width selectable row containing its published name, duration or course lesson count, price, and a right-facing navigation indicator.
- Do not use photographs or decorative image tiles. Keep the interface minimal, using text and simple icons.
- On narrow/mobile screens, stack the two cards vertically.
- The catalogue, labels, durations, lesson counts, descriptions and prices are loaded from the school's published data. Do not hardcode demonstration names or prices as universal catalogue entries.
- Course programs may be configured for 10 or 15 lessons, but the actual course name, description, lesson count and price must come from the school's published program data.
- The selected service/course determines the relevant duration and scheduling rules.
- Any applicable branch/location or instructor context must be resolved using the school's service configuration. If customer choice of location or instructor is enabled, present that choice within the existing flow without creating a separate fourth step.

### Screen 2 — Choose a date and available time

- Keep the same visual language and step indicator as screen 1.
- Show a navigable monthly calendar and clearly distinguish available, unavailable and selected dates.
- After a date is selected, show the available start times for that date.
- Selecting a time visibly marks it as selected. Show a concise summary of the selected date and time.
- Provide a back action to return to service/course selection and a **Далі** action to continue to contacts.
- Calculate available start times on the server using the school's working schedule, the selected service duration, applicable instructor/resource/location, existing confirmed lessons and scheduling constraints.
- Do not offer a time that would overlap an existing confirmed lesson or fall outside the applicable working schedule.
- Availability must be refreshed/revalidated when the request is submitted and again when an administrator confirms it; a displayed slot is not a reservation.
- Pending requests do not reserve or block a slot. The administrator must be shown any conflict that arises before review.
- Use the school's configured time zone consistently for calendar display, slot calculation and stored booking times.

### Screen 3 — Contact details and request summary

- Required fields:
  - Student name.
  - Phone number.
- Optional field:
  - Email address.
- Include the required consent checkbox for processing personal data, with a link to the school's privacy policy. Submission is unavailable until required consent is provided.
- Show a booking summary containing the selected service/course, date, time and published price.
- Provide a **Надіслати заявку** action.
- Validate required fields and the selected service/date/time on the server; browser-side validation is supplementary only.
- After successful submission, show a concise success state: **Заявку надіслано**, status **Очікує підтвердження**, a note that the administrator will contact the student to confirm, and a summary of the requested service/date/time.
- Do not present the request as a confirmed appointment.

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
- The administrator can inspect the student's contact details, selected program/service, applicable location/instructor, requested time and availability/conflict information.
- The administrator can confirm or reject the request.
- Confirmation creates or links the canonical school lesson/booking using existing organization and school tenant boundaries.
- The system records who made the decision and when.
- All reads and writes are scoped to the owning `organization_id`; school/branch access follows existing authorization rules.

## Public school page and website widget

- The public school profile contains school information and a booking entry point.
- The school's **Записатися** button opens the booking flow in a modal window.
- The embeddable widget can be installed on a school's independently hosted website using a documented embed snippet and rendered inline at the location chosen by the school.
- Modal and embedded modes use the same booking screens and workflow. Do not build or maintain separate versions of the booking flow.
- The widget is responsive and usable on mobile and desktop. In embedded mode it adapts to the host container width; on desktop the service catalogue uses two columns, while on mobile the columns stack vertically.
- The approved visual direction is a clean, minimal interface with a light surface, restrained blue accents, rounded service rows/cards, clear typography and simple icons; no photographs in the service catalogue.
- Keep the three-step progress indicator consistent across screens. Provide back navigation between steps and a close action where the host presentation supports it (for example, the modal).
- The school can configure supported visual branding (at minimum logo and theme/accent color) without being able to alter security or booking rules. The widget must support light and dark host themes or an explicit school-selected theme.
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
5. Public page and widget use the same booking API, shared UI flow and business rules.
6. The service-selection screen immediately displays the two expanded categories: individual lessons and training courses.
7. The date/time screen displays only currently available candidate slots based on service duration and scheduling constraints, with server-side revalidation.
8. The contact screen requires name and phone, permits an optional email, captures privacy consent and displays a booking summary.
9. Successful submission displays a pending-confirmation success state, not a confirmed appointment.
10. Tenant isolation and existing role permissions are enforced server-side.
11. The widget is responsive and can be embedded at a school-chosen location on a third-party website.
12. Modal and embedded modes share the same three-step booking experience and server-side booking capability.
