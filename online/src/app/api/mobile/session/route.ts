import { NextResponse } from "next/server";
import { getMobileOrganizationContexts } from "@/lib/mobile-organization-context";
import { verifyMobileAccessToken } from "@/lib/mobile-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  const claims = verifyMobileAccessToken(authorization.slice("Bearer ".length).trim());
  if (!claims) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const organizations = await getMobileOrganizationContexts(authorization);

  return NextResponse.json({
    user: { id: claims.sub, email: claims.email },
    organizations: organizations.map(context => ({
      id: context.organizationId,
      name: context.organizationName,
      organizationType: context.organizationType,
      role: context.role,
      instructorId: context.instructorId,
    })),
    localOnly: organizations.length === 0,
  }, { headers });
}
