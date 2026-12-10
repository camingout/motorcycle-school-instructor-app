import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { organizationInvites, organizationMembers, users } from "@/lib/db/schema";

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
function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function GET() {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const now = new Date();
  const rows = await getDb().select({
    id: organizationInvites.id,
    email: organizationInvites.email,
    role: organizationInvites.role,
    expiresAt: organizationInvites.expiresAt,
    acceptedAt: organizationInvites.acceptedAt,
    createdAt: organizationInvites.createdAt,
  }).from(organizationInvites).where(eq(organizationInvites.organizationId, context.organizationId));

  return NextResponse.json({
    invitations: rows.map((invite) => ({
      ...invite,
      status: invite.acceptedAt ? "accepted" : invite.expiresAt > now ? "pending" : "expired",
    })),
  }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  let body: unknown;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const record = typeof body === "object" && body !== null ? body as Record<string, unknown> : {};
  const email = typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
  const role = record.role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return error("Вкажіть коректну email-адресу.", 400);
  }
  if (role !== "admin" && role !== "instructor") {
    return error("Можна запросити лише адміністратора або інструктора.", 400);
  }
  if (role === "admin" && context.role !== "owner") {
    return error("Лише власник мотошколи може запрошувати адміністраторів.", 403);
  }
  if (email === context.email) {
    return error("Ви вже є учасником цієї організації.", 409);
  }

  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const db = getDb();
  let invite;
  try {
    invite = await db.transaction(async (tx) => {
    const [existingUser] = await tx.select({ id: users.id }).from(users)
      .where(eq(users.email, email)).limit(1);
    if (existingUser) {
      const [membership] = await tx.select({ status: organizationMembers.status })
        .from(organizationMembers).where(and(
          eq(organizationMembers.organizationId, context.organizationId),
          eq(organizationMembers.userId, existingUser.id),
        )).limit(1);
      if (membership?.status === "active") throw new Error("INVITE_ALREADY_MEMBER");
      if (membership?.status === "suspended") throw new Error("INVITE_MEMBER_SUSPENDED");
    }

    await tx.update(organizationInvites)
      .set({ expiresAt: now })
      .where(and(
        eq(organizationInvites.organizationId, context.organizationId),
        eq(organizationInvites.email, email),
        isNull(organizationInvites.acceptedAt),
        gt(organizationInvites.expiresAt, now),
      ));

    const [created] = await tx.insert(organizationInvites).values({
      organizationId: context.organizationId,
      email,
      role,
      tokenHash: hashToken(token),
      expiresAt,
      createdByUserId: context.userId,
    }).returning({
      id: organizationInvites.id,
      email: organizationInvites.email,
      role: organizationInvites.role,
      expiresAt: organizationInvites.expiresAt,
    });
    return created;
    });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "INVITE_ALREADY_MEMBER") {
      return error("Цей користувач уже є учасником мотошколи.", 409);
    }
    if (cause instanceof Error && cause.message === "INVITE_MEMBER_SUSPENDED") {
      return error("Доступ цього користувача призупинено. Спочатку поновіть його членство.", 409);
    }
    throw cause;
  }

  return NextResponse.json({
    invitation: invite,
    invitePath: `/invite/accept?token=${encodeURIComponent(token)}`,
  }, { status: 201, headers });
}
