import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getActiveOrganizationCookieOptions,
  getAvailableOrganizationsForCurrentUser,
} from "@/lib/organization-context";

export const dynamic = "force-dynamic";

function hasSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const organizations = await getAvailableOrganizationsForCurrentUser();
  const cookieStore = await cookies();
  const cookieOrganizationId = cookieStore.get(ACTIVE_ORGANIZATION_COOKIE)?.value;
  const selectedOrganizationId =
    organizations.length === 1
      ? organizations[0].organizationId
      : organizations.some((organization) => organization.organizationId === cookieOrganizationId)
        ? cookieOrganizationId
        : null;

  return NextResponse.json(
    { organizations, selectedOrganizationId },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId =
    typeof body === "object" && body !== null && "organizationId" in body
      ? (body as { organizationId?: unknown }).organizationId
      : null;

  if (typeof organizationId !== "string") {
    return NextResponse.json({ error: "organizationId is required" }, { status: 400 });
  }

  const organizations = await getAvailableOrganizationsForCurrentUser();
  const selected = organizations.find((organization) => organization.organizationId === organizationId);
  if (!selected) {
    return NextResponse.json({ error: "Organization access denied" }, { status: 403 });
  }

  const cookieStore = await cookies();
  cookieStore.set(
    ACTIVE_ORGANIZATION_COOKIE,
    selected.organizationId,
    getActiveOrganizationCookieOptions(),
  );

  return NextResponse.json(
    { selectedOrganizationId: selected.organizationId },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
