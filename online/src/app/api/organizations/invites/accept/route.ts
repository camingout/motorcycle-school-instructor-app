import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ACTIVE_ORGANIZATION_COOKIE, getActiveOrganizationCookieOptions } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, instructorSchoolAssignments, schools, organizationInvites, organizationMembers, organizations, users } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const email = session?.user?.email?.trim().toLowerCase();
  if (!userId || !email) return error("Unauthorized", 401);

  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const token = typeof body === "object" && body !== null && "token" in body
    ? (body as { token?: unknown }).token
    : null;
  if (typeof token !== "string" || token.length < 32 || token.length > 128) return error("Invalid invitation token", 400);

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = new Date();
  try {
    const accepted = await getDb().transaction(async (tx) => {
      const [invite] = await tx.select({
        id: organizationInvites.id,
        organizationId: organizationInvites.organizationId,
        email: organizationInvites.email,
        role: organizationInvites.role,
        expiresAt: organizationInvites.expiresAt,
        acceptedAt: organizationInvites.acceptedAt,
      }).from(organizationInvites).where(eq(organizationInvites.tokenHash, tokenHash)).limit(1);

      if (!invite || invite.acceptedAt || invite.expiresAt <= now) throw new Error("INVITE_INVALID");
      if (invite.email.toLowerCase() !== email) throw new Error("INVITE_EMAIL_MISMATCH");

      const [organization] = await tx.select({ name: organizations.name }).from(organizations)
        .where(and(eq(organizations.id, invite.organizationId), isNull(organizations.deletedAt))).limit(1);
      if (!organization) throw new Error("INVITE_ORGANIZATION_UNAVAILABLE");

      const [membership] = await tx.select({
        id: organizationMembers.id,
        status: organizationMembers.status,
        role: organizationMembers.role,
      }).from(organizationMembers).where(and(
        eq(organizationMembers.organizationId, invite.organizationId),
        eq(organizationMembers.userId, userId),
      )).limit(1);
      const [user] = await tx.select({
        fullName: users.fullName,
        email: users.email,
      }).from(users).where(eq(users.id, userId)).limit(1);
      if (!user) throw new Error("INVITE_USER_UNAVAILABLE");

      if (membership?.status === "suspended") throw new Error("MEMBERSHIP_SUSPENDED");

      const [consumed] = await tx.update(organizationInvites)
        .set({ acceptedAt: now })
        .where(and(
          eq(organizationInvites.id, invite.id),
          isNull(organizationInvites.acceptedAt),
          gt(organizationInvites.expiresAt, now),
        )).returning({ id: organizationInvites.id });
      if (!consumed) throw new Error("INVITE_ALREADY_USED");

      if (membership?.status === "active") {
        return { organizationId: invite.organizationId, organizationName: organization.name, role: membership.role, alreadyMember: true };
      }

      if (membership) {
        await tx.update(organizationMembers).set({
          role: invite.role,
          status: "active",
          joinedAt: now,
        }).where(eq(organizationMembers.id, membership.id));
      } else {
        await tx.insert(organizationMembers).values({
          organizationId: invite.organizationId,
          userId,
          role: invite.role,
          status: "active",
          joinedAt: now,
        });
      }

      if (invite.role === "instructor") {
        await tx.insert(instructors).values({
          organizationId: invite.organizationId,
          userId,
          displayName: user.fullName?.trim() || user.email,
          email: user.email,
          isActive: true,
        }).onConflictDoUpdate({
          target: [instructors.organizationId, instructors.userId],
          set: {
            displayName: user.fullName?.trim() || user.email,
            email: user.email,
            isActive: true,
            updatedAt: now,
          },
        });
        const [mainSchool] = await tx.select({ id: schools.id }).from(schools).where(and(
          eq(schools.organizationId, invite.organizationId),
          eq(schools.isMain, true),
          eq(schools.isActive, true),
        )).limit(1);
        if (!mainSchool) throw new Error("INVITE_MAIN_SCHOOL_UNAVAILABLE");
        const [instructor] = await tx.select({ id: instructors.id }).from(instructors).where(and(
          eq(instructors.organizationId, invite.organizationId),
          eq(instructors.userId, userId),
          eq(instructors.isActive, true),
        )).limit(1);
        if (!instructor) throw new Error("INVITE_INSTRUCTOR_UNAVAILABLE");
        await tx.insert(instructorSchoolAssignments).values({
          organizationId: invite.organizationId, instructorId: instructor.id, schoolId: mainSchool.id,
        }).onConflictDoNothing();
      }
      return { organizationId: invite.organizationId, organizationName: organization.name, role: invite.role, alreadyMember: false };
    });

    const cookieStore = await cookies();
    cookieStore.set(
      ACTIVE_ORGANIZATION_COOKIE,
      accepted.organizationId,
      getActiveOrganizationCookieOptions(),
    );
    return NextResponse.json({ accepted: true, ...accepted }, { headers });
  } catch (cause) {
    const code = cause instanceof Error ? cause.message : "";
    if (code === "INVITE_EMAIL_MISMATCH") return error("Це запрошення адресоване іншій email-адресі.", 403);
    if (code === "MEMBERSHIP_SUSPENDED") return error("Ваш доступ до цієї організації призупинено. Зверніться до власника.", 403);
    if (code === "INVITE_ORGANIZATION_UNAVAILABLE") return error("Організація більше недоступна.", 410);
    if (code === "INVITE_USER_UNAVAILABLE") return error("Обліковий запис не знайдено.", 404);
    if (code === "INVITE_MAIN_SCHOOL_UNAVAILABLE" || code === "INVITE_INSTRUCTOR_UNAVAILABLE") return error("Не вдалося підготувати профіль інструктора та його доступ до головної школи.", 409);
    if (code === "INVITE_ALREADY_USED") return error("Запрошення вже використано.", 409);
    if (code === "INVITE_INVALID") return error("Запрошення недійсне або прострочене.", 410);
    console.error("Invitation acceptance failed", cause);
    return error("Не вдалося прийняти запрошення.", 500);
  }
}
