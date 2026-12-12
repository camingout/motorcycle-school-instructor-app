export function createGoogleTokenInfoRequest(accessToken: string) {
  return {
    // Google documents access-token introspection as GET with access_token.
    // The credential is sent only to Google's HTTPS endpoint; never log this URL.
    url: `https://oauth2.googleapis.com/tokeninfo?${new URLSearchParams({ access_token: accessToken })}`,
    init: {
      method: "GET",
      cache: "no-store" as const,
      signal: AbortSignal.timeout(8000),
    } satisfies RequestInit,
  };
}

export function isGoogleUpstreamTemporaryFailure(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

export function getGoogleTokenInfoErrorCode(payload: unknown): string {
  if (!payload || typeof payload !== "object" || !("error" in payload)) return "unknown";
  const value = (payload as { error?: unknown }).error;
  return typeof value === "string" && /^[a-z0-9_]{1,64}$/i.test(value)
    ? value
    : "unknown";
}

export function getGoogleTokenRemainingSeconds(
  tokenInfo: { expires_in?: string | number; exp?: string | number },
  nowSeconds = Math.floor(Date.now() / 1000),
): number {
  const expiresIn = Number(tokenInfo.expires_in);
  if (tokenInfo.expires_in !== undefined && Number.isFinite(expiresIn)) return expiresIn;
  const expiresAt = Number(tokenInfo.exp);
  return Number.isFinite(expiresAt) ? expiresAt - nowSeconds : Number.NaN;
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
