import { NextResponse } from "next/server";
import { getMobileOrganizationContext } from "@/lib/mobile-organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: Request) {
  const context = await getMobileOrganizationContext(
    request.headers.get("authorization"),
    request.headers.get("x-organization-id"),
  );
  if (!context) {
    return NextResponse.json({ error: "A valid active organization selection is required" }, {
      status: 401,
      headers,
    });
  }

  return NextResponse.json({
    user: { id: context.userId, email: context.email },
    organization: {
      id: context.organizationId,
      name: context.organizationName,
      role: context.role,
      instructorId: context.instructorId,
    },
  }, { headers });
}
