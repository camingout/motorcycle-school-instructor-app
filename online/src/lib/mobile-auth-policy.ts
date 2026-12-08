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

export function hasSingleActiveMobileOrganization(
  organizations: readonly unknown[],
): boolean {
  return organizations.length === 1;
}
