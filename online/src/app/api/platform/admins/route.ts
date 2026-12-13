import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { platformAdmins, platformAdminAuditLogs } from "@/lib/db/schema";
import { requirePlatformAccess } from "@/lib/platform-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const emailPattern = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
const roles = ["admin", "support", "viewer"] as const;

function responseError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function normalizedEmail(body: Record<string, unknown>) {
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  return emailPattern.test(email) && email.length <= 254 ? email : null;
}

export async function GET() {
  const access = await requirePlatformAccess(["super_admin", "admin", "support", "viewer"]);
  if (!access) return responseError("Forbidden", 403);

  const rows = await getDb().select({
    email: platformAdmins.email,
    role: platformAdmins.role,
    status: platformAdmins.status,
    createdAt: platformAdmins.createdAt,
    revokedAt: platformAdmins.revokedAt,
  }).from(platformAdmins).where(ne(platformAdmins.role, "super_admin"));

  return NextResponse.json({ administrators: rows }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return responseError("Invalid request origin", 403);
  const access = await requirePlatformAccess(["super_admin"]);
  if (!access) return responseError("Only the super administrator can grant access", 403);

  const body = await readJson(request);
  if (!body) return responseError("Invalid JSON", 400);
  const email = normalizedEmail(body);
  const role = body.role;
  if (!email || !roles.includes(role as typeof roles[number])) {
    return responseError("Перевірте email та роль адміністратора.", 400);
  }
  const selectedRole = role as typeof roles[number];
  if (email === access.email) return responseError("Обліковий запис Super Admin не можна додавати повторно.", 409);

  const result = await getDb().transaction(async (tx) => {
    const [existing] = await tx.select().from(platformAdmins).where(eq(platformAdmins.email, email)).limit(1);
    if (existing?.role === "super_admin" || existing?.status === "active") return "conflict" as const;

    if (existing) {
      await tx.update(platformAdmins).set({
        role: selectedRole,
        status: "active",
        revokedAt: null,
        createdByUserId: access.userId,
      }).where(eq(platformAdmins.id, existing.id));
    } else {
      await tx.insert(platformAdmins).values({
        email,
        role: selectedRole,
        status: "active",
        createdByUserId: access.userId,
      });
    }

    await tx.insert(platformAdminAuditLogs).values({
      actorUserId: access.userId,
      targetUserId: existing?.userId ?? null,
      targetEmail: email,
      action: "admin_granted",
      details: { role: selectedRole },
    });
    return "created" as const;
  });

  if (result === "conflict") return responseError("Цей email вже має активний доступ.", 409);
  return NextResponse.json({ success: true }, { status: 201, headers });
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return responseError("Invalid request origin", 403);
  const access = await requirePlatformAccess(["super_admin"]);
  if (!access) return responseError("Only the super administrator can change roles", 403);

  const body = await readJson(request);
  if (!body) return responseError("Invalid JSON", 400);
  const email = normalizedEmail(body);
  const role = body.role;
  if (!email || !roles.includes(role as typeof roles[number])) return responseError("Invalid email or role", 400);
  const selectedRole = role as typeof roles[number];

  const result = await getDb().transaction(async (tx) => {
    const [target] = await tx.select().from(platformAdmins)
      .where(and(eq(platformAdmins.email, email), eq(platformAdmins.status, "active"))).limit(1);
    if (!target || target.role === "super_admin") return false;

    await tx.update(platformAdmins).set({ role: selectedRole }).where(eq(platformAdmins.id, target.id));
    await tx.insert(platformAdminAuditLogs).values({
      actorUserId: access.userId,
      targetUserId: target.userId,
      targetEmail: email,
      action: "admin_role_changed",
      details: { from: target.role, to: selectedRole },
    });
    return true;
  });

  if (!result) return responseError("Administrator not found", 404);
  return NextResponse.json({ success: true }, { headers });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return responseError("Invalid request origin", 403);
  const access = await requirePlatformAccess(["super_admin"]);
  if (!access) return responseError("Only the super administrator can revoke access", 403);

  const body = await readJson(request);
  if (!body) return responseError("Invalid JSON", 400);
  const email = normalizedEmail(body);
  if (!email) return responseError("Invalid email", 400);

  const result = await getDb().transaction(async (tx) => {
    const [target] = await tx.select().from(platformAdmins)
      .where(and(eq(platformAdmins.email, email), eq(platformAdmins.status, "active"))).limit(1);
    if (!target || target.role === "super_admin") return false;

    await tx.update(platformAdmins).set({
      status: "revoked",
      revokedAt: new Date(),
    }).where(eq(platformAdmins.id, target.id));
    await tx.insert(platformAdminAuditLogs).values({
      actorUserId: access.userId,
      targetUserId: target.userId,
      targetEmail: email,
      action: "admin_revoked",
      details: { role: target.role },
    });
    return true;
  });

  if (!result) return responseError("Administrator not found", 404);
  return NextResponse.json({ success: true }, { headers });
}
