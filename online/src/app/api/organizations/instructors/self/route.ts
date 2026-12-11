import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { instructors, instructorSchoolAssignments, schools } from "@/lib/db/schema";
import { requireOrganizationContext } from "@/lib/organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function GET() {
  const context = await requireOrganizationContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  const [profile] = await getDb().select({
    id: instructors.id,
    displayName: instructors.displayName,
  }).from(instructors).where(and(
    eq(instructors.organizationId, context.organizationId),
    eq(instructors.userId, context.userId),
    eq(instructors.isActive, true),
  )).limit(1);
  if (!profile) return NextResponse.json({ instructor: null }, { headers });
  return NextResponse.json({ instructor: profile }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers });

  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return NextResponse.json({ error: "Organization owner or admin access required" }, { status: 403, headers });

  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.user.id !== context.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  const displayName = session.user.name?.trim() || context.email;
  const now = new Date();
  const [profile] = await getDb().insert(instructors).values({
    organizationId: context.organizationId,
    userId: context.userId,
    displayName,
    email: context.email,
    isActive: true,
  }).onConflictDoUpdate({
    target: [instructors.organizationId, instructors.userId],
    set: {
      displayName,
      email: context.email,
      isActive: true,
      updatedAt: now,
    },
  }).returning({ id: instructors.id });

  if (!profile) return NextResponse.json({ error: "Не вдалося створити профіль інструктора." }, { status: 500, headers });
  const [mainSchool] = await getDb().select({ id: schools.id }).from(schools).where(and(
    eq(schools.organizationId, context.organizationId),
    eq(schools.isMain, true),
    eq(schools.isActive, true),
  )).limit(1);
  if (!mainSchool) return NextResponse.json({ error: "У мотошколі не налаштовано головну школу." }, { status: 409, headers });
  await getDb().insert(instructorSchoolAssignments).values({
    organizationId: context.organizationId, instructorId: profile.id, schoolId: mainSchool.id,
  }).onConflictDoNothing();
  return NextResponse.json({ instructorId: profile.id, created: true }, { status: 201, headers });
}
