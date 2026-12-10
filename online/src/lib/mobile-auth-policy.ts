export function createGoogleTokenInfoRequest(accessToken: string) {
  return {
    url: "https://www.googleapis.com/oauth2/v2/tokeninfo",
    init: {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ access_token: accessToken }),
      cache: "no-store" as const,
      signal: AbortSignal.timeout(8000),
    } satisfies RequestInit,
  };
}

export function parseAllowedGoogleClientIds(rawClientIds?: string | null): string[] {
  if (!rawClientIds) return [];
  return rawClientIds
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isAllowedGoogleTokenAudience(
  tokenInfo: { issued_to?: string; audience?: string },
  allowedClientIds: readonly string[],
): boolean {
  if (allowedClientIds.length === 0) return true;
  const candidate = (tokenInfo.issued_to || tokenInfo.audience || "").trim();
  return Boolean(candidate && allowedClientIds.includes(candidate));
}

export function hasInstructorMobileOrganization(
  organizations: readonly { instructorId?: string | null }[],
): boolean {
  return organizations.some((organization) =>
    typeof organization.instructorId === "string" && organization.instructorId.length > 0
  );
}
