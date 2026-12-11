export type MobileOrganization = {
  organizationId: string;
  organizationName: string;
  organizationType?: string;
  role: "owner" | "admin" | "instructor";
  instructorId: string | null;
};

export type MobileSignInResult = {
  accessToken: string;
  tokenType: "Bearer";
  expiresAt: string;
  user: { id: string; email: string };
  organizations: MobileOrganization[];
  activeOrganizationId: string | null;
};

type ApiError = { error?: string };

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  "https://motorcycle-school-instructor-app.vercel.app"
).replace(/\/+$/, "");

export async function signInWithGoogleAccessToken(
  googleAccessToken: string,
): Promise<MobileSignInResult> {
  if (!googleAccessToken.trim()) {
    throw new Error("Google did not provide an identity token");
  }

  const response = await fetch(`${API_BASE_URL}/api/mobile/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ googleAccessToken }),
  });

  const body = await response.json().catch(() => ({} as ApiError));
  if (!response.ok) {
    const message = typeof body?.error === "string"
      ? body.error
      : `Mobile sign-in failed (${response.status})`;
    throw new Error(message);
  }

  if (
    !body ||
    typeof body.accessToken !== "string" ||
    body.tokenType !== "Bearer" ||
    typeof body.expiresAt !== "string" ||
    !body.user ||
    typeof body.user.id !== "string" ||
    typeof body.user.email !== "string" ||
    !Array.isArray(body.organizations)
  ) {
    throw new Error("The server returned an invalid sign-in response");
  }

  const organizations = body.organizations as MobileOrganization[];
  return {
    ...(body as Omit<MobileSignInResult, "activeOrganizationId">),
    activeOrganizationId: organizations.length === 1 ? organizations[0].organizationId : null,
  };
}
