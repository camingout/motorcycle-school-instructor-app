# Production, billing, environments, database and permissions

**Status:** agreed architecture. Sections marked "proposed" describe future billing tables, not tables already implemented.
**Scope:** Instructor Pro web, Android, Neon Postgres, Google Calendar and future payment integration.

## 1. Core decisions

- Build the final Production mechanism first. Testing follows in a separate full-featured Staging copy.
- Production and Staging have separate deployments, Neon databases, environment variables, secrets, OAuth credentials/callbacks, calendar accounts and payment credentials.
- Staging has full functionality with billing disabled. Commercial Production has billing enabled and no trial period.
- The personal instructor mode is free, perpetual and Android-first. It is not a school subscription and remains available if a school subscription expires.
- One Google identity/account can create one school as owner. Ownership is fixed to the creator's internal user identity and is not transferable.
- An owner may also be invited to other schools as admin/instructor. Personal instructor data remains a separate context.
- School data is tenant-isolated by organization_id. No school merge, cross-school data transfer or cross-school backup restore.
- The school owner pays. Admins and instructors do not buy separate subscriptions or consume separate trials.
- Subscription expiry restricts access according to policy but never automatically deletes school data.

## 2. Environments

### Production
- Production Vercel deployment and separate Neon database.
- Real customer identities and school data.
- Production Google OAuth/Calendar credentials.
- Production payment credentials and verified webhook endpoint after commercial launch.
- BILLING_ENABLED=true for commercial operation.

### Staging
- Separate Vercel Preview/Staging deployment and separate Neon project/branch/database.
- Same approved application code, schema and migrations as Production.
- Full access to all features; BILLING_ENABLED=false.
- Separate Google OAuth application/callbacks and test calendar accounts.
- Payment provider sandbox credentials/webhooks for payment-flow testing.
- Synthetic or irreversibly anonymized data only. Never copy Production passwords, OAuth refresh tokens, payment secrets or unnecessary personal data.

### Release sequence
1. Implement the final Production architecture, including subscription enforcement.
2. Create/refresh Staging from approved Production code and schema.
3. Test owner/admin/instructor/personal journeys, Android sync, Calendar, backup/restore, billing sandbox, webhook handling and restricted states.
4. Deploy to Production only after explicit approval.
5. Take and verify a recoverable Production backup before launch cleanup.
6. Remove only reviewed test/seed records using a repeatable cleanup script/migration. Preserve schema, migrations, system configuration and auditability; do not blindly drop/recreate the database.
7. Configure Production OAuth/payment secrets, enable billing, run approved smoke tests and only then open public registration.

Production is not a test playground. Any destructive Production cleanup requires separate explicit approval and a verified backup.

## 3. Billing rules and feature flag

BILLING_ENABLED is a server-side environment variable, not a client setting.

- false: school subscription checks are bypassed for Staging, so all school organizations can use all features. Authentication, membership validation, role authorization, tenant isolation and data validation remain mandatory.
- true: every paid school operation checks the current subscription for the exact organization_id on the server.
- Personal instructor organizations (organization_type = private_instructor) are exempt in both modes.
- No trial period, no trial countdown and no trial fields are required for the agreed launch model.
- One subscription belongs to one school organization. Owner is payer and billing authority. Admins/instructors inherit school access and do not pay separately.
- A successful verified payment grants entitlement. Expired, canceled, failed or pending payment is not active unless the provider confirms a paid-through period.
- On expiry/non-payment, enter a defined restricted mode; retain data and preserve access to billing, account, support and agreed export paths.
- A verified successful payment restores access.
- Webhooks require signature verification, idempotency, persistence and safe handling of duplicate/out-of-order events. Browser redirects are never proof of payment.
- Store provider references and necessary metadata only; never store raw card numbers or CVV.
- Subscription identity is tied to stable organization_id, not the school's display name. Prefer archive/tombstone over physical deletion.

### Server authorization and entitlement sequence

1. Authenticate the user.
2. Resolve the active organization from verified membership. A client-supplied organization_id is never proof of access.
3. Authorize the requested action for the user's role in that organization.
4. If it is a personal instructor organization, apply personal-mode rules.
5. If it is a school and billing is disabled, continue after authorization.
6. If it is a school and billing is enabled, load that organization's subscription and check entitlement.
7. Continue only if the entitlement allows the operation; otherwise return a consistent billing-required/restricted response.

The flag disables only billing enforcement. It must never disable authentication, authorization or tenant isolation.

## 4. Identity and tenant model

- users.id is the internal stable identity used by application foreign keys and ownership rules.
- Google auth_provider + auth_subject is the stable external identity key. Email is a unique contact/login attribute, not the primary ownership key, because email can change.
- organizations.id is the stable tenant identifier.
- organization_members links users to organizations and stores role and membership status.
- The active organization cookie is only a selector; each request revalidates membership and role.
- Every school-owned business record carries organization_id. Related foreign keys should include organization scope where appropriate.
- One school owner per internal user/Google identity; creation attempts must be serialized and checked server-side.
- No ownership transfer. An admin is not an owner.
- A user can have school memberships and a separate personal instructor organization. Switching contexts never merges records.

## 5. Database structure

This section maps the schema currently present in online/src/lib/db/schema.ts on the architecture branch and distinguishes it from proposed billing additions. It is a logical guide, not a replacement for Drizzle schema or migrations.

### 5.1 Current identity and tenant tables

| Table | Purpose | Scope |
|---|---|---|
| users | Internal user id, auth provider/subject, unique email and profile | Global identity |
| organizations | Tenant id, name, organization_type, timezone, soft-delete timestamp | One school or personal context |
| organization_members | organization_id, user_id, role, status, joined date | Membership within one tenant |
| instructors | Instructor profile, optional linked user_id, organization_id, active state | Organization |
| organization_invites | Organization, invited email, role, token hash, expiry/acceptance | Organization |

organization_type includes school and private_instructor (the schema also permits training_center and other). Membership roles are owner, admin and instructor. Invite roles are admin and instructor. A personal instructor is a private_instructor organization with an owner membership and instructor profile; it is not a fourth membership role.

### 5.2 Current school operations tables

| Area | Tables | Purpose |
|---|---|---|
| Locations | schools | Main location and branches |
| Instructor/location links | instructor_school_assignments, instructor_school_preferences | Assignment and presentation preferences |
| Students | students | Organization-scoped student directory |
| Lesson catalog | lesson_types, course_templates | Organization-owned lesson types and course templates |
| Catalog/location availability | lesson_type_school_availability, course_template_school_availability | Availability by physical location |
| Student courses | student_courses | Course snapshot, student/instructor, lesson counters and status |
| Lessons | lessons | Scheduled organization-owned lessons |
| Scheduling | organization_weekly_schedules, organization_schedule_intervals, organization_schedule_overrides, organization_schedule_override_intervals, weekly_schedules, schedule_intervals, schedule_overrides, schedule_override_intervals | Weekly schedules and exceptions |
| Booking | booking_requests | Organization-scoped booking requests |
| Student payments | payments | Operational payments between student and school; not SaaS subscription payments |
| Audit and mobile sync | audit_logs, mobile_sync_mappings, sync_records | Audit trail and Android synchronization |

### 5.3 Current Google Calendar tables

| Table | Purpose |
|---|---|
| google_calendar_connections | Organization/instructor connection; encrypted refresh token and key version |
| google_oauth_transactions | OAuth transaction and PKCE state |
| instructor_calendar_proposals | Calendar proposals, where applicable |
| lesson_calendar_sync | Lesson-to-event mapping and sync status |

Calendar sync remains one-way from Instructor Pro to Google Calendar. Staging uses separate OAuth credentials and test accounts. Production tokens must never be copied into Staging.

### 5.4 Proposed SaaS billing tables — not implemented yet

| Proposed table | Core fields | Purpose |
|---|---|---|
| subscription_plans | id, code, name, billing_period, price_amount, currency, is_active, features/limits | Versioned tariff catalog; preserve historical prices |
| organization_subscriptions | id, organization_id, plan_id, provider, provider_customer_id, provider_subscription_id, status, current_period_start/end, cancel_at_period_end | Current subscription/entitlement for a school |
| subscription_payments | id, organization_id, subscription_id, provider, provider_payment_id, amount, currency, status, paid_at, invoice/receipt reference | SaaS subscription payment history, separate from student payments |
| payment_webhook_events | id, provider, provider_event_id unique, event_type, received_at, processed_at, processing_status, safe metadata | Webhook idempotency and audit |

Recommended constraints:
- Subscription references organizations.id; personal instructor organizations cannot have a school subscription.
- Enforce one current subscription per school.
- Unique provider payment/event identifiers prevent duplicate processing.
- Use fixed-precision numeric amounts and explicit ISO currency.
- Preserve payment history; corrections are new records/events, not destructive edits.
- No trial start/end fields in the agreed no-trial model.
- Historical payment records should retain price/currency snapshots even if a plan changes.
- Keep sensitive card data and provider secrets out of database JSON metadata.

## 6. Roles and permissions

All permissions are scoped to the active organization. Server/API checks are authoritative; hiding navigation is only a UX measure.

| Capability | Owner | Admin | School instructor | Personal instructor |
|---|---:|---:|---:|---:|
| School settings and branches | Yes | Operational scope | No | N/A |
| Manage school staff and invitations | Yes | Yes, delegated scope | No | N/A |
| School student directory on web | Yes | Yes | No | N/A |
| Lesson catalog and course templates | Yes | Yes | No | N/A |
| Create/assign/manage school lessons on web | Yes | Yes | No | N/A |
| Assigned school lessons in Android | If instructor profile exists | If instructor profile exists | Yes | N/A |
| Permitted actions on assigned lessons in Android | By assignment | By assignment | Yes | N/A |
| School-wide web calendar and reports | Yes | Yes | No | N/A |
| School SaaS subscription and billing | Yes | No by default | No | N/A |
| Pay school subscription | Yes | No | No | N/A |
| Personal lessons/students in Android | Separate personal context | Separate personal context | Separate personal context | Yes |
| Personal mode while school is unpaid | Yes | Yes | Yes | Yes |
| Merge/transfer data between schools | No | No | No | No |

Notes:
- Owner is the account that created the school and cannot be replaced/transferred.
- Admin has operational school management rights but is not an owner and has no billing control by default.
- Invited instructor has restricted school membership: school lessons are assigned by owner/admin and used in Android. No school web calendar, student directory or web lesson management.
- A user may have both a school role and a personal instructor profile; data and contexts remain separate.
- Exact fine-grained admin delegation (for example, whether an admin can invite another admin) must be explicitly decided before implementation.

## 7. Backup, restore and deletion

- Organization backup contains organization_id; restore is allowed only into the same organization ID.
- Server validates the authenticated target organization and verifies every imported row belongs to that exact organization.
- A backup from School A cannot be restored into School B, even if the same person has access to both.
- No cross-school merge, import, restore or ownership transfer.
- Personal instructor data is not included in a school backup, and vice versa.
- Subscription/payment history and identity/security records are excluded from ordinary school-data backups unless a separate audited billing export is designed.
- Prefer soft-delete/archive/tombstone for organizations; preserve owner and subscription history to prevent recreation-based bypass.

## 8. Security and operations

- Never trust client-supplied organization_id, role, subscription status or payment success.
- Revalidate membership and organization status on every server request.
- Apply tenant scope to queries, mutations, exports, restore and Android sync.
- Keep secrets in environment-specific secret stores; never commit them to Git.
- Verify provider webhooks cryptographically and process idempotently.
- Restrict billing management to owner unless delegated permission is explicitly added later.
- Audit school creation, role/invite changes, subscription changes, payment events, restore attempts and administrative actions.
- Test backups and migrations in Staging before Production. Destructive Production migration/cleanup requires explicit approval and a verified backup.

## 9. Decisions required before implementation of billing

1. Final tariff names, prices, billing periods and limits.
2. Payment provider and merchant account.
3. Exact restricted mode after expiry, including read-only/export and retry/grace behavior.
4. Whether admin may view billing information (owner remains payer).
5. Invoice/receipt and tax requirements for the target legal entity/market.
6. Provider webhook event mapping, refunds and chargebacks.

Until these are decided, billing tables and provider integration remain proposals. Do not create Production payment tables or process real payments yet.


## 9. Platform administration hierarchy

Platform administration is a global security domain, separate from organization memberships and school roles.

| Platform role | Capabilities |
|---|---|
| Super Admin | Sole authority to grant, change and revoke platform access; full platform administration |
| Admin | Platform operational administration; cannot manage platform administrators |
| Support | Read-only access to approved support/audit views |
| Viewer | Read-only access to platform overview and audit views |

Rules:
- There is exactly one active Super Admin. Its initial identity is bootstrapped from the verified Google account matching the server-only `PLATFORM_SUPER_ADMIN_EMAIL` environment variable, then bound to the immutable internal `users.id`.
- The email setting is only an initial bootstrap selector. Once the Super Admin row exists, a different account matching a changed environment value cannot replace it.
- The Super Admin cannot be granted, changed, or revoked through the ordinary administration API. The application API never offers a Super Admin role option.
- Only Super Admin can grant access to an email, change a platform role, or revoke access. Invited email addresses are bound to an internal user ID only after that verified Google account signs in.
- Platform roles do not grant school ownership, organization membership, or access to tenant records by themselves.
- Every privileged mutation writes an append-only platform audit event with actor, target, action, timestamp and safe metadata.
- All platform API endpoints enforce authorization server-side and use private no-store responses. Hiding a page or navigation link is not an authorization control.
- Staging and Production must have independent `PLATFORM_SUPER_ADMIN_EMAIL` configuration and independent platform-admin records. Never copy platform-admin access records between environments.
- The initial Super Admin email must be configured as a server environment variable before first access to `/platform-admin`. Do not hardcode the email in source control.
