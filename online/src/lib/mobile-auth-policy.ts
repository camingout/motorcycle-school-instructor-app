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


export function describeGoogleTokenRejection(
  status: number,
  payload: unknown,
): { errorCode: string | null; errorDescription: string | null; message: string } {
  const record = payload && typeof payload === "object"
    ? payload as Record<string, unknown>
    : {};
  const clean = (value: unknown) => typeof value === "string"
    ? value.replace(/[\\u0000-\\u001f\\u007f]/g, "").trim().slice(0, 120) || null
    : null;
  const errorCode = clean(record.error);
  const errorDescription = clean(record.error_description);
  const details = [errorCode, errorDescription].filter(Boolean).join(": ");
  return {
    errorCode,
    errorDescription,
    message: `Google rejected the access token (HTTP ${status}${details ? `: ${details}` : ""}). Sign in again and retry.`,
  };
}
