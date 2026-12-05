# Android app and Google Calendar integration

## Confirmed product decisions

- Keep the existing Moto Instructor calendar and its lesson workflow.
- Android is the first native mobile target; keep the Vercel web version working.
- Google account: the instructor's personal Gmail.
- Sync direction: one-way only, from Moto Instructor to Google Calendar.
- Changes made directly in Google Calendar must never overwrite lesson data in Moto Instructor.
- The app owns lesson details and financial fields. Google Calendar receives only the event details needed for scheduling.

## Target architecture

1. **Expo / React Native Android app** — shared calendar UI and lesson form.
2. **Local persistence and an outbox** — lessons remain available offline; pending create/update/delete operations are retried safely.
3. **Vercel API** — handles Google authorization-code exchange and refresh-token operations. Long-lived Google credentials must not be embedded in the Android bundle.
4. **Google Calendar API** — insert, update, and delete events in the instructor-selected calendar.
5. **Event mapping** — persist the Google calendar ID and event ID alongside each lesson; use the stable lesson ID to prevent duplicate events.

Use only the Google OAuth scopes required for event synchronization and calendar selection: `https://www.googleapis.com/auth/calendar.events` and `https://www.googleapis.com/auth/calendar.calendarlist.readonly`. The second scope is required to list calendars and display the instructor’s writable calendar choices. Do not request full mailbox or broad Google account access.

## Implementation phases

### Phase 1 — Android foundation
- Upgrade Expo SDK incrementally from the existing SDK 50 to a currently supported SDK.
- Align React, React Native, Expo modules, and web dependencies at every SDK step.
- Keep the existing web export and verify it still deploys to Vercel.
- Configure EAS Build with an internal APK profile and a Play Store AAB profile.
- Set the permanent Android application ID before the first installable release.

### Phase 2 — Google authorization
- Use Google's supported native sign-in flow for Android in an Expo development build.
- Configure OAuth consent, Android OAuth client (package name + signing certificate SHA-1), and a web/server OAuth client for the backend code exchange.
- Store refresh credentials only on the server, encrypted at rest. Keep short-lived access tokens out of source control and logs.
- Ask the instructor to choose the target Google Calendar after connecting the account.

### Phase 3 — one-way event synchronization
- On lesson create: insert one Google Calendar event.
- On lesson edit: update the linked event, never insert a second copy.
- On lesson delete: delete the linked event.
- Persist sync state (pending, synced, error) and retry transient failures.
- Make operations idempotent and handle expired authorization by requesting reconnection.
- Never import edits from Google Calendar back into lesson records.

### Phase 4 — verification and release
- Test offline creation followed by reconnection, duplicate prevention, edits, deletes, expired tokens, and revoked access.
- Verify the web build and Android APK separately.
- Produce an AAB only after the instructor has tested the APK.

## External setup required before live Google connection

- Google Cloud project with Google Calendar API enabled.
- OAuth consent screen configured for the instructor's Gmail account.
- Android OAuth client after the permanent application ID and EAS signing certificate are known.
- Web OAuth client credentials for the Vercel server-side token exchange.
- Vercel environment variables for OAuth secrets and encryption key. Never commit secrets to GitHub.

## Current repository constraints

- The app currently uses Expo SDK 50, React Native 0.73, and a static Expo Web export.
- The current App.tsx stores lessons in device-local AsyncStorage only.
- There is no Google OAuth flow, API backend, or event-ID mapping yet.
- Do not enable a live Google connection until the server-side token exchange and secure credential storage are implemented.
- SDK upgrades must be incremental and verified; do not jump directly from SDK 50 to a new major version in one untested change.
