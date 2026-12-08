export function isVerifiedGoogleProfile(profile: {
  sub?: string;
  email?: string;
  email_verified?: boolean;
}): boolean {
  return Boolean(
    profile.sub?.trim() &&
    profile.email?.trim() &&
    profile.email_verified === true
  );
}

export function hasSingleActiveMobileOrganization(
  organizations: readonly unknown[],
): boolean {
  return organizations.length === 1;
}
