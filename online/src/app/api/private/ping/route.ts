import { NextResponse } from "next/server";
import { getCurrentOrganizationContext } from "@/lib/organization-context";

export async function GET() {
  const context = await getCurrentOrganizationContext();
  if (!context) {
    return NextResponse.json(
      { error: "Active organization membership required" },
      { status: 403, headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  }

  return NextResponse.json({
    ok: true,
    service: "instructor-pro-online",
    access: context.role,
    organizationId: context.organizationId,
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

// CI validation: private API tenant isolation
