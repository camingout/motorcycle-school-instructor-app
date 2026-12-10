# Google sign-in access policy

The private instructor area allows any Google account whose `email_verified` claim is exactly `true` and has a non-empty email address.

On first verified sign-in (both on web via NextAuth and on Android via `POST /api/mobile/auth/google`), `bootstrapGoogleIdentity` creates the user record, an initial `private_instructor` organization, an active `owner` membership, and an active instructor profile. While the Google Cloud OAuth consent screen remains in **Testing** mode, Google itself restricts OAuth access to accounts listed under Test Users.

Keep `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_SECRET` (at least 32 characters for mobile bearer token signing), and any database connection string in server-side environment variables. Optionally set `GOOGLE_ANDROID_CLIENT_ID` (comma-separated if multiple Android clients exist) to enforce OAuth client audience matching on mobile token exchange. Never expose secrets through `NEXT_PUBLIC_*` variables or commit real credentials.
