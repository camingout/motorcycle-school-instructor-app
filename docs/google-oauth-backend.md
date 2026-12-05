# Secure Google OAuth backend

This API runs as Vercel Node.js Functions alongside the existing static Expo Web export. It does not change the current mobile app or its local lesson storage.

## Flow

1. The app opens `GET /api/google/oauth/start` in the system browser.
2. The server creates a signed, short-lived OAuth state and PKCE verifier, stores both in Secure + HttpOnly + SameSite=Lax cookies, and redirects to Google.
3. Google redirects to `/api/google/oauth/callback`. The server validates state, exchanges the code using the **Web OAuth client secret**, verifies the Google ID token, and enforces `GOOGLE_ALLOWED_EMAIL`.
4. The server encrypts the refresh token with AES-256-GCM and stores it in Upstash Redis. A random one-time ticket (5-minute TTL) is sent back to the app's fixed `motoinstructor://google-auth` deep link.
5. The app exchanges the one-time ticket with `POST /api/google/oauth/complete` and stores the resulting 30-day API session in Android secure storage (Expo SecureStore will be added with the app-side flow).
6. `GET /api/google/status` and `POST /api/google/disconnect` require that signed session.

Google refresh tokens and client secrets are never returned to the app. The API never logs OAuth codes, tokens, secrets, or request bodies. The app receives only a short-lived, one-use handoff ticket and its own signed API session.

## Vercel requirements

Connect an **Upstash Redis** store to the Vercel project. The integration must provide these server environment variables:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

Use the same Redis database for Production API functions. Do not expose either variable with a `NEXT_PUBLIC_` prefix.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables. Set them for **Production**; Preview is optional and should use a separate Redis database and separate secrets if enabled.

| Variable | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | Client ID of the Google **Web application** OAuth client (not the Android client ID) |
| `GOOGLE_CLIENT_SECRET` | Client secret of that same Web OAuth client |
| `GOOGLE_REDIRECT_URI` | Exact production URL: `https://YOUR-PRODUCTION-DOMAIN/api/google/oauth/callback` |
| `GOOGLE_APP_REDIRECT_URI` | `motoinstructor://google-auth` |
| `GOOGLE_ALLOWED_EMAIL` | The one Gmail address permitted to connect |
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | Unique base64-encoded 32-byte key |
| `GOOGLE_OAUTH_STATE_SECRET` | Unique random secret (at least 32 random bytes) |
| `GOOGLE_SESSION_SECRET` | A different unique random secret (at least 32 random bytes) |

Generate each of the three secrets independently; do not reuse one value:

```bash
openssl rand -base64 32
openssl rand -base64 32
openssl rand -base64 32
```

Never put secret values in GitHub, source files, screenshots, or chat. Do not use the Android OAuth client secret (Android clients do not have one) in the backend.

## Google Cloud redirect URI

After confirming the Vercel Production domain, add this exact URI to the Web OAuth client under Google Auth Platform → Clients → the Web client → Authorized redirect URIs:

```
https://YOUR-PRODUCTION-DOMAIN/api/google/oauth/callback
```

The domain must be the real Production domain shown by Vercel, not a preview deployment URL. The URI in Google Cloud and `GOOGLE_REDIRECT_URI` must match exactly, including HTTPS and path.

Request only the scopes needed for the integration:

```
openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly
```

`calendar.events` allows creating, updating, and deleting events. `calendar.calendarlist.readonly` is additionally required by `calendarList.list` so the instructor can view and choose a writable calendar. The latter grants read-only access to calendar-list metadata; it does not grant access to read event contents.

## Endpoints

- `GET /api/google/oauth/start` — starts browser OAuth + PKCE.
- `GET /api/google/oauth/callback` — validates callback, exchanges code, verifies the account, encrypts/stores refresh token, and redirects to the app with a one-time ticket.
- `POST /api/google/oauth/complete` — consumes a one-time ticket and returns a signed API session.
- `GET /api/google/status` — returns connection status for the signed-in instructor.
- `POST /api/google/disconnect` — revokes Google's refresh token and deletes the encrypted record.

The OAuth endpoints are not live until all required Vercel variables and the Upstash Redis connection are configured. The Android deep-link handler and SecureStore session handling are a separate next step. Calendar event CRUD and the offline outbox are not implemented yet.

## Security notes

- OAuth state is signed and expires after 10 minutes; PKCE uses S256.
- OAuth cookies are Secure, HttpOnly, SameSite=Lax and scoped to the OAuth route.
- Callback identity is checked against Google's tokeninfo endpoint, including audience, issuer and verified email.
- Only `GOOGLE_ALLOWED_EMAIL` can connect.
- Refresh token is encrypted with AES-256-GCM before storage; the encryption key stays in Vercel environment variables.
- Handoff ticket is random, single-use (Redis GETDEL), and expires after 5 minutes.
- API session is HMAC-SHA256 signed and expires after 30 days.
- Disconnect revokes the Google refresh token and removes the stored encrypted credential.

Before production use, add rate limiting/monitoring and rotate the session if the app is reinstalled or lost. The API must be deployed to the same stable Production origin used by the Google OAuth redirect.

## Google OAuth Testing-mode limitation

The Google Cloud project is currently configured as External with the instructor added as a test user. While the publishing status remains **Testing**, Google issues refresh tokens that expire after 7 days when the app requests Calendar scopes. This is a Google policy, not a backend bug. The integration can be tested in that mode, but it will require reconnecting weekly. For continuous use, plan the Google OAuth publishing/verification process for the sensitive Calendar scope before relying on long-lived background synchronization. See [Google OAuth refresh-token expiration](https://developers.google.com/identity/protocols/oauth2#expiration) and [Google app publishing status](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview).
