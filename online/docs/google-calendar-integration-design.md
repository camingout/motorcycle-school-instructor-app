# Google Calendar integration design

Status: implementation in progress; OAuth Connect/callback and authenticated calendar listing/selection routes implemented; CI validation pending  
Date: 2026-12-07  
Target branch: `feat/instructor-pro-online-foundation`

## 1. Goals and boundaries

Implement one-way synchronization from Instructor Pro to Google Calendar for authenticated instructors. The online database is the source of truth for lesson data and ownership. Google Calendar is an external projection of a persisted lesson.

Included:
- Connect and disconnect a Google account from an authenticated instructor profile.
- Store Google refresh credentials server-side in encrypted form.
- Select a writable calendar.
- Create, update, and delete the corresponding Google event when a lesson is created, changed, cancelled, or deleted in Instructor Pro.
- Retry transient failures without creating duplicate events.
- Keep all operations tenant-scoped.

Not included in the first implementation:
- Importing Google Calendar events into Instructor Pro.
- Public booking directly into Google Calendar.
- Multiple Google accounts connected to one instructor.
- Sharing one Google connection among multiple instructors.
- Client-side access tokens or direct Google Calendar API calls from the browser/mobile client.

## 2. Existing database facts

The current Drizzle schema already contains:
- `users`, `organization_members`, `instructors` for identity and tenant membership.
- `lessons` with organization, student, instructor, start/end timestamps, status, and `external_calendar_event_id`.
- `audit_logs` and `sync_records` for audit and generic synchronization metadata.

The schema does **not** currently contain:
- A Google account connection/credential table.
- A provider calendar ID on an instructor or organization.
- A durable Calendar event sync state, retry counter, or last sync error associated with a lesson.

The legacy Vercel integration uses Redis and a separate 30-day bearer session. Those credentials and sessions are not trusted by this service and will not be reused as online authorization.

## 3. Ownership model

For the initial release, one Google connection belongs to one internal instructor record:
- Connection key: `organization_id + instructor_id`.
- `user_id` records the authenticated user who authorized the connection.
- The instructor must belong to the active organization and be active.
- The connected Google identity subject is stored as provider metadata, not used as the app's authorization principal.
- Authorization always begins with NextAuth and `requireOrganizationContext()`; client-provided organization, instructor, or user IDs are never sufficient proof of access.

This supports a private instructor account and the later school case where each instructor connects their own calendar. Organization-wide shared calendars can be added as a separate explicit mode later.

## 4. Proposed persistence

Add a tenant-scoped `google_calendar_connections` table:
- `id` UUID primary key.
- `organization_id` UUID not null.
- `instructor_id` UUID not null.
- `authorized_by_user_id` UUID not null.
- `provider` text constrained to `google`.
- `google_subject` text not null.
- `google_email` text not null.
- `refresh_token_ciphertext` text not null.
- `encryption_key_version` text not null.
- `calendar_id` text not null after calendar selection.
- `calendar_summary` text nullable.
- `status` text constrained to `active`, `reauthorization_required`, `disconnected`.
- `connected_at`, `last_verified_at`, `created_at`, `updated_at` timestamps.
- Unique constraint on `(organization_id, instructor_id, provider)`.
- Composite foreign key to `instructors(organization_id, id)`; foreign key to `users(id)`.
- Index by `organization_id, instructor_id, status`.

Credential encryption:
- AES-256-GCM with a dedicated 32-byte server-only key from environment configuration.
- Store versioned ciphertext containing IV, authentication tag, and ciphertext.
- Never return ciphertext, refresh tokens, access tokens, client secret, or encryption metadata to clients.
- Never log credentials or OAuth callback query parameters.
- Key rotation must support decrypting the previous version and re-encrypting on successful use.

Add a tenant-scoped `lesson_calendar_sync` table:
- `id` UUID primary key.
- `organization_id`, `lesson_id`, `instructor_id` UUID not null.
- `connection_id` UUID not null.
- `provider_event_id` text nullable.
- `desired_action` text constrained to `upsert` or `delete`.
- `sync_status` text constrained to `pending`, `synced`, `failed`.
- `attempt_count` integer not null default 0.
- `next_attempt_at` timestamp nullable.
- `last_error_code` text nullable (safe, normalized code only).
- `last_synced_at`, `created_at`, `updated_at` timestamps.
- Unique constraint on `(organization_id, lesson_id, connection_id)`.
- Composite foreign key to `lessons(organization_id, id)`.
- Index for pending work by `sync_status, next_attempt_at` and tenant.

Do not put access tokens in either table. Access tokens are short-lived and should be fetched on the server from the encrypted refresh token when needed.

## 5. OAuth flow

1. Authenticated instructor requests connect; server calls `requireOrganizationContext()` and verifies instructor membership/active status.
2. Server creates a cryptographically random state and PKCE verifier/challenge, stores a short-lived one-time OAuth transaction server-side, and sets a Secure, HttpOnly, SameSite=Lax cookie.
3. Redirect to Google with only required scopes: `openid`, `email`, `calendar.events`, and `calendar.calendarlist.readonly`.
4. Callback validates state against both the cookie and server-side transaction, validates PKCE, exchanges code, and verifies the ID token signature/audience/issuer/expiry using a maintained Google auth library (not an unverified tokeninfo-only trust decision).
5. Verify email is verified. Do not restrict all users to a single global `GOOGLE_ALLOWED_EMAIL`; bind the verified Google subject to the already authenticated internal user/instructor who initiated the flow.
6. Encrypt and store refresh token under the dedicated key. Do not store credentials until the complete callback validation succeeds.
7. Return to a same-origin settings page. Do not issue an app bearer ticket or expose Google tokens to the client.
8. Calendar selection is performed through an authenticated server endpoint and only accepts a calendar returned by Google with writer/owner access.

OAuth transaction state must be single-use, short-lived (about 10 minutes), and deleted/consumed atomically on callback. Redirect destinations must be fixed same-origin paths, not caller-provided arbitrary URLs.

### 5.1 OAuth transaction persistence

The transaction table is `google_oauth_transactions` (migration `0002_google_oauth_transactions.sql`):

- `id`: UUID primary key.
- `organization_id`, `instructor_id`, `user_id`: required scope.
- `state_hash`: unique lowercase SHA-256 hex digest; the raw OAuth state is never persisted.
- `code_verifier_ciphertext`: AES-256-GCM encrypted PKCE verifier.
- `encryption_key_version`: server-side key version used for the verifier.
- `expires_at`: required expiry, capped at the 10-minute transaction TTL.
- `created_at`: creation timestamp.

Tenant integrity is enforced with composite foreign keys to the instructor and organization membership. The transaction service additionally requires the membership to remain active and the instructor to remain active and linked to the initiating user.

The PKCE verifier is encrypted with the existing versioned Google secret key. AES-GCM additional authenticated data binds the ciphertext to the transaction scope and state hash, so moving ciphertext between users, instructors, organizations, or state records causes decryption to fail.

Consumption is a single conditional SQL `DELETE ... RETURNING` operation constrained by all three scope IDs, the state hash, expiry, active membership, and active instructor ownership. Concurrent callbacks therefore cannot both obtain the verifier. A failed decryption still leaves the transaction consumed (fail closed). Expired rows can be removed by the bounded cleanup helper.

The route layer must derive `user_id`, `organization_id`, and `instructor_id` from the authenticated server-side organization context. It must also compare the callback state with the Secure, HttpOnly, SameSite=Lax state cookie before consuming the server-side record. No scope identifier may be trusted from callback query parameters. The authorization request also sends an OIDC nonce bound to the one-time state value, and the callback rejects an ID token whose signed `nonce` claim does not match it.

Current authorization boundary: this first implementation permits a user to connect only the active instructor profile linked to that same user. Owner/admin delegation to connect another instructor's Google account is intentionally not enabled until the school policy is explicitly defined.

Organization selection is now explicit for users with multiple active memberships. `getCurrentOrganizationContext()` uses the server-set HttpOnly organization-selection cookie and revalidates the membership and organization on each request. The Connect route refuses to proceed when there is no unambiguous active organization context.


## 6. Lesson synchronization

All lesson writes happen in the online service database first. Within the same database transaction as a lesson create/update/delete, write or update the sync-outbox row for every active configured connection. A worker or protected internal job processes pending rows. If the transaction fails, neither the lesson mutation nor its outbox update commits.

For `upsert`:
- Load the lesson by both `lesson_id` and the server-derived `organization_id`; require the lesson's instructor to match the connected instructor.
- Derive event title, description, start/end, and timezone on the server from persisted lesson/student/course data and organization timezone.
- Use a deterministic Google event ID derived from a stable lesson UUID using Google's allowed event-ID character set, or persist and reuse the first provider event ID. Never accept an arbitrary event ID from a client.
- Include private extended properties containing the stable lesson ID, tenant ID, and connection ID (opaque IDs only, no student phone/email).
- Before every update or delete, GET the provider event and require an exact match for all private ownership markers. Use the event ETag with If-Match on mutation to avoid overwriting a concurrently changed event.
- Insert if no event exists; on deterministic-ID conflict, fetch and verify the existing event before recovery. Marker mismatch is a permanent failure; never patch or delete an unowned event.
- Mark sync complete only after Google confirms success.

For `delete` / cancellation:
- Prefer deleting or marking the event cancelled according to product behavior; decide this explicitly before implementation.
- Only mutate an event whose private marker matches the expected lesson and connection.
- A missing event is an idempotent success. Before deletion, fetch and verify the same private lesson/tenant/connection marker; a marker mismatch is a permanent failure.

Retries:
- Retry network errors, rate limits, and provider 5xx with bounded exponential backoff and jitter.
- Do not retry permanent invalid-grant errors; set connection to `reauthorization_required`.
- Store only normalized error codes and safe diagnostics, never raw provider payloads or tokens.
- Prevent concurrent processing of the same outbox row using a transactional claim/lease.

## 7. API authorization contract

Every route:
- Uses server-side NextAuth session and `requireOrganizationContext()`.
- Resolves the instructor from the organization context; never trusts client-supplied `organizationId` or `userId`.
- For lesson operations, scopes every query by both `organizationId` and lesson ID.
- Restricts connection management to the instructor who owns that instructor profile, or owner/admin roles under an explicitly defined school policy.
- Uses CSRF-safe same-origin POST/DELETE semantics and validates all request data.
- Returns generic errors to clients; secrets and provider internals remain server-only.

Suggested routes (names are provisional):
- `GET /api/private/google-calendar/connection`
- `POST /api/private/google-calendar/connect`
- `GET /api/private/google-calendar/callback`
- `GET /api/private/google-calendar/calendars`
- `PUT /api/private/google-calendar/calendar`
- `DELETE /api/private/google-calendar/connection`

The OAuth callback must validate the short-lived server-side transaction and restore the initiating authenticated user/instructor context; it must not trust a client-supplied tenant identifier.

## 8. Security and reliability tests

Required before enabling the feature:
- Unauthenticated requests cannot start, complete, inspect, or disconnect a connection.
- A user from organization A cannot read or mutate organization B's connection or lesson.
- Instructor A cannot sync instructor B's lesson unless an explicit owner/admin permission allows it.
- OAuth state mismatch, replay, expiry, missing cookie, wrong PKCE verifier, wrong token audience/issuer, and unverified email all fail closed.
- OAuth callback cannot be redirected to an arbitrary origin.
- Refresh token is encrypted at rest and never appears in API responses/logs.
- Invalid/revoked refresh token moves connection to reauthorization-required.
- Duplicate/replayed outbox jobs do not create duplicate events.
- Event ID tampering or marker mismatch never updates/deletes another event.
- Google 429/5xx and network failures retry safely; permanent errors stop retrying.
- Disconnect prevents further sync and handles provider revocation failure honestly.

## 9. Implementation sequence

1. Add schema definitions and migration files only; inspect generated SQL and run schema/type checks. Do not apply migrations to production.
2. Add crypto/token service and OAuth transaction storage; unit-test encryption, decryption, tamper detection, state, and PKCE.
3. Connect route implemented: authenticated same-origin POST, self-owned active instructor scope, server-side state/PKCE transaction, short-lived HttpOnly state cookie, fixed callback URI, and redirect to Google. Callback/token exchange and calendar-selection routes remain pending.
4. Add the OAuth callback, token verification/exchange, and encrypted connection persistence.
5. Add authenticated calendar-selection routes.
6. Add transactional lesson outbox writes and an idempotent sync processor.
7. Add UI for connect/status/calendar selection/disconnect and sync health.
8. Run CI and isolated test-branch validation. Only consider production migration after explicit approval.

## 10. Explicit non-goals

- No reuse of legacy `moto-instructor-api` bearer sessions.
- No use of the legacy Redis token keys as the new source of truth.
- No direct Google API calls from the browser.
- No inbound sync from Google to Instructor Pro.
- No production migrations, secrets changes, OAuth console changes, Vercel changes, or deployment as part of this design step.


## 6.1 Background outbox worker

The protected worker endpoint is implemented at `GET /api/cron/google-calendar-sync`:

- Requires `Authorization: Bearer <CRON_SECRET>`; the secret is compared using a constant-time comparison.
- Selects only due `pending` outbox rows whose connection is active and has a selected calendar.
- Revalidates the connection's authorizing user against an active organization membership and the same active instructor profile; deleted organizations are excluded.
- Processes a bounded batch, claims each row with a conditional update/lease, and stores only normalized provider error codes.
- Uses bounded retry delays; revoked refresh credentials move the connection to `reauthorization_required`.
- Returns aggregate counts only; no student details or credentials are returned.

The endpoint is not yet scheduled by Vercel and no deployment secret has been created. Add `CRON_SECRET` to the deployment secret store and configure the Vercel Cron schedule only after the worker passes CI and a deliberate deployment approval. The existing user-triggered sync endpoint remains separate and organization/instructor scoped.


## 6.2 Disconnect and transactional outbox hardening

- The authenticated `DELETE /api/private/google-calendar/connection` route is scoped to the current user's own active instructor profile.
- It attempts Google refresh-token revocation, but always completes the local disconnect even if Google's revocation endpoint is unavailable.
- Local disconnect marks the connection `disconnected`, clears the selected calendar, replaces the stored ciphertext with a non-secret revocation sentinel, and marks outstanding sync rows failed with `connection_disconnected`. Existing Google events are intentionally left untouched.
- Lesson create, update, cancellation, and deletion now mutate the lesson and enqueue its Calendar outbox row(s) in the same PostgreSQL transaction.
- Event updates and deletes first fetch the Google event and verify its private `instructorPro`, `organizationId`, `lessonId`, and `connectionId` markers. ETags are passed as `If-Match` on mutations.
