export type GoogleSignInPolicyInput = {
  provider?: string | null;
  email?: string | null;
  emailVerified?: boolean;
};

export function isAllowedGoogleSignIn({
  provider,
  email,
  emailVerified,
}: GoogleSignInPolicyInput): boolean {
  if (provider !== "google" || emailVerified !== true) return false;

  return Boolean(email?.trim());
}
