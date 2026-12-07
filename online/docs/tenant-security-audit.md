# Tenant security audit

Audit date: 2026-12-07  
Audited branch: `feat/instructor-pro-online-foundation`  
Audited revision: `f6aa3d1b246d8b8178e3baecbbc0622ccbb03577`

## Scope and result

Reviewed the complete `online/src` tree, API route handlers, server-rendered private pages, the schedule editor, booking demo, authentication configuration, organization context helper, and database connection module.

There are currently no Server Actions (no `"use server"` modules) and no production data APIs for students, lessons, payments, or schedule persistence. The online service is still a foundation/demo, not a complete multi-tenant application.

## Existing route inventory

| Route | Access | Finding |
| --- | --- | --- |
| `/api/auth/[...nextauth]` | NextAuth-managed | Standard NextAuth GET/POST handler. Sign-in is restricted by the Google verified-email allowlist and identity bootstrap. |
| `/api/health/db` | Public | Executes only `select 1`; response exposes generic availability, not tenant or database data. |
| `/api/private/ping` | Active organization required | Calls `getCurrentOrganizationContext()`; returns only role and organization ID. |
| `/private-test` | Active organization required | Server page redirects to sign-in if context is missing. |
| `/private-test/schedule` | Active organization required | Server page redirects to sign-in if context is missing. |

## Client-side demo boundaries

- `WeeklyScheduleEditor` persists the weekly schedule and date overrides only in browser `localStorage`. It makes no API requests and does not update server-side availability.
- The public booking form uses hard-coded demo time slots. Submission only changes local React state; it does not transmit or persist the name, phone, date, or selected time.
- These screens must not be presented as live booking or shared schedule functionality until server persistence, validation, authorization, and availability calculation are implemented.

## Authorization baseline

- `organization-context.ts` is server-only and derives the user from the authenticated NextAuth session.
- It requires an active membership, an allowed organization role, and a non-deleted organization.
- The current lookup chooses the oldest active organization membership. This is acceptable only as a temporary single-organization assumption; it is ambiguous for users belonging to multiple organizations.
- `requireOrganizationContext(allowedRoles)` is available for role-restricted handlers, but it is not yet used by resource APIs because those APIs do not exist.
- The database currently has no RLS policies enabled (verified separately on the isolated schema-validation branch). Application-level tenant scoping is therefore mandatory.

## Required controls before adding real data APIs

1. Resolve the authenticated user by a stable internal user ID or verified provider subject, rather than relying solely on email as the session-to-user lookup key.
2. Establish an explicit active-organization selection for users with multiple memberships. Never trust a client-supplied organization ID as authorization.
3. Every private API route and Server Action must call the server-side organization guard and scope every read, update, and delete by the authorized `organizationId`.
4. Validate request bodies and path/query parameters on the server; enforce role-specific permissions for writes and destructive actions.
5. Add tenant-isolation tests that attempt cross-organization reads and writes, including inactive memberships and deleted organizations.
6. Design and test PostgreSQL RLS policies on the isolated Neon test branch before considering production rollout. Do not enable RLS or run production migrations as part of this audit.
7. Move schedule settings and booking requests from local demo state into tenant-scoped server persistence before describing them as operational features.

## Legacy Google Calendar API audit

Audit scope: root-level Vercel handlers under `api/google/`, shared `server/googleOAuth.js`, and the mobile client helper `src/googleCalendarApi.ts` on `feat/interface-languages` (base revision `5a70646c30e04945fc9ac879cc61c3e97194384e`). This is a static source review; no live OAuth flow, Redis data, Google account, or production endpoint was accessed.

### Route inventory

| Route | Authentication / behavior | Finding |
| --- | --- | --- |
| `GET /api/google/oauth/start` | Public OAuth initiation | Creates signed state and PKCE verifier; stores them in Secure, HttpOnly, SameSite=Lax cookies and redirects to Google. |
| `GET /api/google/oauth/callback` | State + cookie + PKCE validation | Exchanges authorization code, verifies ID token through Google tokeninfo, checks verified email against `GOOGLE_ALLOWED_EMAIL`, encrypts refresh token in Redis, and issues a one-time app handoff ticket. |
| `POST /api/google/oauth/complete` | One-time ticket | Atomically consumes a 5-minute Redis ticket and returns a signed 30-day bearer API session. |
| `GET /api/google/status` | Bearer session | Returns connected status and selected calendar metadata. |
| `POST /api/google/disconnect` | Bearer session | Requests Google token revocation and deletes the stored credential. The revocation HTTP status is not checked before reporting disconnected. |
| `GET /api/google/calendars` | Bearer session | Refreshes access token and lists calendar metadata, including writable status. |
| `GET/PUT /api/google/calendar` | Bearer session | Reads or stores the selected writable calendar in the encrypted account record. |
| `POST /api/google/events` | Bearer session | Creates, updates, or deletes Calendar events, using a caller-provided lesson ID and private event property as the association check. |

### Positive controls observed

- OAuth authorization uses state, a PKCE S256 challenge, and short-lived Secure/HttpOnly/SameSite=Lax cookies.
- Callback checks the exact state cookie match, token audience, issuer, verified email, and a single configured allowed email.
- The authorization code, client secret, ID/access/refresh tokens, and request bodies are not intentionally logged.
- Refresh tokens are encrypted with AES-256-GCM before Redis storage; the encryption key is held in server environment configuration.
- The app receives a random, single-use, five-minute handoff ticket rather than the Google refresh token.
- API sessions are HMAC-SHA256 signed and use a bearer header rather than ambient browser cookies.
- Calendar IDs are selected server-side from calendars returned by Google, and selection requires owner or writer access.
- Event updates/deletes with an explicit event ID verify the event's private lesson marker before mutating it.

### Findings and required changes before reuse

1. **Separate identity systems.** The legacy API authorizes one `GOOGLE_ALLOWED_EMAIL` and keys encrypted credentials by Google subject. The online service separately uses `ADMIN_EMAIL`, NextAuth, internal `users.id`, and organization membership. There is no verified mapping between a legacy bearer session and an online `userId` / `organizationId`. Do not accept the legacy session as authorization for online tenant data.
2. **No tenant or lesson ownership check.** The legacy events endpoint accepts `lesson_id` and event content from the caller; it has no database lookup to prove that the lesson exists or belongs to the authenticated user's organization. Its private event property check prevents overwriting a different marker when an event ID is supplied, but it is not a substitute for tenant-scoped lesson authorization. The new service must resolve the lesson under the server-derived organization context and derive event details from persisted lesson data.
3. **Long-lived stateless sessions have no revocation mechanism.** The 30-day HMAC bearer token is not tied to a server-side session record. Deleting the Google credential prevents Calendar API use, but does not invalidate an already-issued API session itself. For the online service, use the normal NextAuth session and server-side identity/organization guard; do not transplant this bearer session design.
4. **Disconnect can overstate revocation.** The disconnect handler ignores Google's HTTP response status and deletes the local credential even if Google rejects the revocation request. Return a result that distinguishes local disconnection from confirmed provider revocation, and log only safe status metadata.
5. **OAuth callback validates the app redirect scheme after storing credentials.** Validate `GOOGLE_APP_REDIRECT_URI` before exchanging/storing credentials, and fail closed if it is not the exact expected application redirect. This avoids persisting a connection before discovering a redirect configuration error.
6. **Cookie parsing can throw before callback error handling.** `parseCookies(req)` is called outside the callback's try/catch and uses `decodeURIComponent`; malformed cookie encoding can escape the handler's controlled JSON error path. Make cookie parsing tolerant or move it inside guarded error handling.
7. **Session claim validation is minimal.** Session verification checks signature, audience, subject, and expiry, but does not validate issued-at time or a server-side session/revocation record. This is another reason not to reuse these sessions for online access.
8. **Operational resilience is incomplete.** OAuth token, tokeninfo, Redis, and Calendar fetches have no explicit request timeout in the reviewed code. Calendar listing in the shared helper stops after ten pages without indicating truncation. Add bounded timeouts, explicit pagination limits/continuation behavior, and safe monitoring before production reuse.
9. **Event idempotency differs between clients.** The mobile helper uses a deterministic event ID and the `instructorProLessonId` private marker. The server endpoint instead searches by `motoInstructorLessonId` and may return the first of up to two matches. These identifiers and retry semantics must be unified in a single server-owned implementation before connecting the new service.

### Recommended target design

- Keep Google refresh tokens exclusively in server-side storage, encrypted with a dedicated key.
- Link each Google connection to the authenticated internal `users.id` (and, where the product permits it, a specific organization/instructor identity); never use email alone as the authorization key.
- Route every Calendar operation through an authenticated online API that calls `requireOrganizationContext()`, loads the lesson by both its ID and authorized organization ID, and derives the event payload on the server.
- Keep one-way synchronization: app/database to Google Calendar only. Persist calendar ID, event ID, sync status, and retry/outbox state against the tenant-scoped lesson.
- Use one consistent stable lesson marker and idempotent upsert/delete implementation. Do not allow the client to choose arbitrary event content or to claim ownership of a lesson.
- Implement credential disconnect/revocation semantics and tests for revoked refresh tokens, expired sessions, cross-tenant lesson IDs, duplicate retries, event ID tampering, and Google API failures.

### Audit conclusion

The legacy integration has useful OAuth foundations (PKCE, state, encrypted refresh-token storage, one-time ticket exchange), but it is a single-allowlisted-account design coupled to a separate 30-day bearer session and has no tenant-aware lesson authorization. Reuse selected low-level OAuth/token-storage concepts only after refactoring them behind the online identity and organization context. Do not expose or migrate the legacy endpoints as-is.

## Out of scope

This audit does not change production services, Vercel configuration, secrets, Google OAuth settings, Redis contents, or either Neon database branch. No migration or live Google API call was performed.
