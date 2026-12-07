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

## Out of scope

This audit covers the Next.js online service under `online/src`. The legacy root-level Google Calendar/Vercel API handlers are a separate surface and require their own OAuth/token and authorization review before being used as part of the online service.
