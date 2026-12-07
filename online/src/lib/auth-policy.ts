export type GoogleSignInPolicyInput = {
  provider?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  adminEmail?: string | null;
};

export function isAllowedAdminGoogleSignIn({
  provider,
  email,
  emailVerified,
  adminEmail,
}: GoogleSignInPolicyInput): boolean {
  if (provider !== "google" || emailVerified !== true) return false;

  const allowedEmail = adminEmail?.trim().toLowerCase();
  const accountEmail = email?.trim().toLowerCase();

  return Boolean(allowedEmail && accountEmail && accountEmail === allowedEmail);
}
