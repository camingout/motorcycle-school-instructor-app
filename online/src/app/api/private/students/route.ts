import { NextResponse } from "next/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { students } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const context = await getCurrentOrganizationContext();
  if (!context || context.userId !== session.user.id || !context.instructorId) {
    return NextResponse.json({ error: "Active instructor profile required" }, { status: 403 });
  }
  const rows = await getDb().select({
    id: students.id, fullName: students.fullName, phone: students.phone,
  }).from(students).where(and(
    eq(students.organizationId, context.organizationId),
    eq(students.status, "active"),
    isNull(students.deletedAt),
  )).orderBy(asc(students.fullName));
  return NextResponse.json({ students: rows }, {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
