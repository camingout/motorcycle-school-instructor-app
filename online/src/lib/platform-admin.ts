import "server-only";

import { and, eq, or } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { platformAdmins, platformAdminAuditLogs, users } from "@/lib/db/schema";

export type PlatformRole = "super_admin" | "admin" | "support" | "viewer";
export type PlatformAccess = { userId: string; email: string; role: PlatformRole };

const normalizedEmail = (value: string) => value.trim().toLowerCase();

async function bootstrapSuperAdmin(userId: string, email: string) {
  const configuredEmail = process.env.PLATFORM_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (!configuredEmail || email !== configuredEmail) return;

  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(await import("drizzle-orm").then(({ sql }) => sql`select pg_advisory_xact_lock(hashtextextended('instructor-pro-super-admin', 0))`));
    const [existing] = await tx.select({ userId: platformAdmins.userId })
      .from(platformAdmins)
      .where(and(eq(platformAdmins.role, "super_admin"), eq(platformAdmins.status, "active")))
      .limit(1);
    if (existing) {
      if (existing.userId !== userId) throw new Error("Super administrator is already bound to another identity");
      return;
    }
    const [user] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
    if (!user || normalizedEmail(user.email) !== configuredEmail) return;
    await tx.insert(platformAdmins).values({
      userId,
      email: configuredEmail,
      role: "super_admin",
      status: "active",
      createdByUserId: userId,
    });
    await tx.insert(platformAdminAuditLogs).values({
      actorUserId: userId,
      targetUserId: userId,
      targetEmail: configuredEmail,
      action: "super_admin_bootstrapped",
      details: { source: "PLATFORM_SUPER_ADMIN_EMAIL" },
    });
  });
}

export async function getPlatformAccess(): Promise<PlatformAccess | null> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const email = session?.user?.email ? normalizedEmail(session.user.email) : "";
  if (!userId || !email) return null;

  try {
    await bootstrapSuperAdmin(userId, email);
    const [user] = await getDb().select({ id: users.id, email: users.email })
      .from(users).where(eq(users.id, userId)).limit(1);
    if (!user || normalizedEmail(user.email) !== email) return null;

    const [byUser] = await getDb().select({
      userId: platformAdmins.userId,
      email: platformAdmins.email,
      role: platformAdmins.role,
      status: platformAdmins.status,
    }).from(platformAdmins).where(and(eq(platformAdmins.userId, userId), eq(platformAdmins.status, "active"))).limit(1);

    if (byUser && byUser.userId === userId) {
      return { userId, email: byUser.email, role: byUser.role as PlatformRole };
    }

    // Invitations are email-bound until the invited person signs in with verified Google identity.
    const [invitation] = await getDb().select().from(platformAdmins).where(and(
      eq(platformAdmins.email, email),
      eq(platformAdmins.status, "active"),
    )).limit(1);
    if (!invitation || invitation.userId) return null;

    const [bound] = await getDb().update(platformAdmins)
      .set({ userId })
      .where(and(eq(platformAdmins.id, invitation.id), eq(platformAdmins.userId, null as never)))
      .returning({ role: platformAdmins.role, email: platformAdmins.email });
    if (!bound) return null;
    return { userId, email: bound.email, role: bound.role as PlatformRole };
  } catch (error) {
    console.error("Platform administrator authorization failed", error);
    return null;
  }
}

export async function requirePlatformAccess(allowed?: PlatformRole[]) {
  const access = await getPlatformAccess();
  if (!access || (allowed && !allowed.includes(access.role))) return null;
  return access;
}

export async function writePlatformAudit(input: {
  actorUserId: string;
  targetUserId?: string | null;
  targetEmail?: string | null;
  action: "admin_granted" | "admin_role_changed" | "admin_revoked" | "admin_login";
  details?: Record<string, unknown>;
}) {
  await getDb().insert(platformAdminAuditLogs).values({
    actorUserId: input.actorUserId,
    targetUserId: input.targetUserId ?? null,
    targetEmail: input.targetEmail ?? null,
    action: input.action,
    details: input.details ?? {},
  });
}
