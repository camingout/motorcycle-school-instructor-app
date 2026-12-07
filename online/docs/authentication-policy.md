# Google sign-in access policy

The private instructor area is restricted to the exact address configured in `ADMIN_EMAIL`.

The sign-in callback accepts only the Google provider, compares the normalized account email with the configured allowlist, and requires Google's `email_verified` claim to be exactly `true`. If `ADMIN_EMAIL` is missing, sign-in is denied.

Keep `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_SECRET`, and any database connection string in server-side environment variables. Never expose them through `NEXT_PUBLIC_*` variables or commit real credentials.
