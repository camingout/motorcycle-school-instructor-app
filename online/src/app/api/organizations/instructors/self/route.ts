import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { and, eq, gt, inArray, isNull, ne } from "drizzle-orm";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { bookingRequests, instructors, instructorSchoolAssignments, lessons, schools } from "@/lib/db/schema";
import { requireOrganizationContext } from "@/lib/organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

async function getOwnProfile(context: { organizationId: string; userId: string }) {
  const [profile] = await getDb().select({
    id: instructors.id,
    displayName: instructors.displayName,
    isActive: instructors.isActive,
  }).from(instructors).where(and(
    eq(instructors.organizationId, context.organizationId),
    eq(instructors.userId, context.userId),
  )).limit(1);
  if (!profile) return { instructor: null, upcomingLessonCount: 0, confirmedBookingCount: 0, otherActiveInstructorCount: 0 };

  const now = new Date();
  const [upcomingLessons, confirmedBookings, otherActiveInstructors] = await Promise.all([
    getDb().select({ id: lessons.id }).from(lessons).where(and(
      eq(lessons.organizationId, context.organizationId),
      eq(lessons.instructorId, profile.id),
      isNull(lessons.deletedAt),
      inArray(lessons.status, ["scheduled", "needs_confirmation"]),
      gt(lessons.startsAt, now),
    )),
    getDb().select({ id: bookingRequests.id }).from(bookingRequests).where(and(
      eq(bookingRequests.organizationId, context.organizationId),
      eq(bookingRequests.instructorId, profile.id),
      eq(bookingRequests.status, "confirmed"),
      gt(bookingRequests.startsAt, now),
    )),
    getDb().select({ id: instructors.id }).from(instructors).where(and(
      eq(instructors.organizationId, context.organizationId),
      eq(instructors.isActive, true),
      ne(instructors.id, profile.id),
    )),
  ]);
  return {
    instructor: profile.isActive ? profile : null,
    upcomingLessonCount: upcomingLessons.length,
    confirmedBookingCount: confirmedBookings.length,
    otherActiveInstructorCount: otherActiveInstructors.length,
  };
}

export async function GET() {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return NextResponse.json({ error: "Organization owner or admin access required" }, { status: 403, headers });
  return NextResponse.json(await getOwnProfile(context), { headers });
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

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers });

  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return NextResponse.json({ error: "Organization owner or admin access required" }, { status: 403, headers });

  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.user.id !== context.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  const result = await getDb().transaction(async (tx) => {
    const [profile] = await tx.select({ id: instructors.id, isActive: instructors.isActive })
      .from(instructors).where(and(
        eq(instructors.organizationId, context.organizationId),
        eq(instructors.userId, context.userId),
      )).limit(1);
    if (!profile) return { missing: true as const };
    if (!profile.isActive) return { deactivated: false as const, instructorId: profile.id };

    const now = new Date();
    const [upcomingLessons, confirmedBookings] = await Promise.all([
      tx.select({ id: lessons.id }).from(lessons).where(and(
        eq(lessons.organizationId, context.organizationId),
        eq(lessons.instructorId, profile.id),
        isNull(lessons.deletedAt),
        inArray(lessons.status, ["scheduled", "needs_confirmation"]),
        gt(lessons.startsAt, now),
      )),
      tx.select({ id: bookingRequests.id }).from(bookingRequests).where(and(
        eq(bookingRequests.organizationId, context.organizationId),
        eq(bookingRequests.instructorId, profile.id),
        eq(bookingRequests.status, "confirmed"),
        gt(bookingRequests.startsAt, now),
      )),
    ]);

    await tx.update(instructors).set({ isActive: false, updatedAt: now }).where(and(
      eq(instructors.id, profile.id),
      eq(instructors.organizationId, context.organizationId),
      eq(instructors.userId, context.userId),
    ));
    return {
      deactivated: true as const,
      instructorId: profile.id,
      upcomingLessonCount: upcomingLessons.length,
      confirmedBookingCount: confirmedBookings.length,
    };
  });

  if ("missing" in result) {
    return NextResponse.json({ error: "Профіль інструктора не знайдено." }, { status: 404, headers });
  }
  return NextResponse.json(result, { headers });
}
