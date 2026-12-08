export type GoogleSignInPolicyInput = {
  provider?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  adminEmail?: string | null;
};

export function isAllowedGoogleSignIn({
  provider,
  email,
  emailVerified,
  adminEmail: _adminEmail,
}: GoogleSignInPolicyInput): boolean {
  if (provider !== "google" || emailVerified !== true) return false;

  return Boolean(email?.trim());
}
