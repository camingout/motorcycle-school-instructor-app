import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ACTIVE_ORGANIZATION_COOKIE, getActiveOrganizationCookieOptions } from "@/lib/organization-context";
import { organizationMembers, organizations, schools } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const email = session?.user?.email?.trim().toLowerCase();
  if (!userId || !email) return error("Unauthorized", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Invalid JSON body", 400);
  }

  const name = typeof body === "object" && body !== null && "name" in body
    ? (body as { name?: unknown }).name
    : null;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 160) {
    return error("Назва мотошколи має містити від 1 до 160 символів.", 400);
  }

  try {
    const db = getDb();
    const created = await db.transaction(async (tx) => {
      const [organization] = await tx.insert(organizations).values({
        name: name.trim(),
        organizationType: "school",
        timezone: "Europe/Kyiv",
      }).returning({
        organizationId: organizations.id,
        organizationName: organizations.name,
        organizationType: organizations.organizationType,
      });

      // Every organization starts with exactly one main school. Additional locations
      // are created later as branches through /api/organizations/schools.
      await tx.insert(schools).values({
        organizationId: organization.organizationId,
        name: organization.organizationName,
        color: "#64748B",
        isActive: true,
        isMain: true,
      });

      await tx.insert(organizationMembers).values({
        organizationId: organization.organizationId,
        userId,
        role: "owner",
        status: "active",
        joinedAt: new Date(),
      });

      return organization;
    });

    const cookieStore = await cookies();
    cookieStore.set(
      ACTIVE_ORGANIZATION_COOKIE,
      created.organizationId,
      getActiveOrganizationCookieOptions(),
    );
    return NextResponse.json({ organization: created, role: "owner" }, { status: 201, headers });
  } catch (cause) {
    console.error("Organization creation failed", cause);
    return error("Не вдалося створити мотошколу. Спробуйте ще раз.", 500);
  }
}
