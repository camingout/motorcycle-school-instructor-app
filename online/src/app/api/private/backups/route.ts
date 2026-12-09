import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { hasOrganizationRole } from "@/lib/tenant-policy";
import { getDb } from "@/lib/db";
import { auditLogs, users } from "@/lib/db/schema";
import {
  buildOrganizationBackup, decryptOrganizationBackup, encryptOrganizationBackup,
  restoreOrganizationBackup, validateBackupPassword,
} from "@/lib/organization-backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const BACKUP_ACTIONS = ["organization_backup_created", "organization_backup_create_failed", "organization_backup_restored", "organization_backup_restore_failed"] as const;

async function getAdminContext() {
  const context = await getCurrentOrganizationContext();
  if (!context) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401, headers }) } as const;
  if (!hasOrganizationRole(context.role, ["owner", "admin"])) {
    return { response: NextResponse.json({ error: "Для резервного копіювання потрібні права адміністратора організації." }, { status: 403, headers }) } as const;
  }
  return { context } as const;
}

export async function GET() {
  const auth = await getAdminContext();
  if ("response" in auth) return auth.response;
  const rows = await getDb().select({
    id: auditLogs.id, action: auditLogs.action, details: auditLogs.details,
    createdAt: auditLogs.createdAt, actorEmail: users.email,
  }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorUserId)).where(and(
    eq(auditLogs.organizationId, auth.context.organizationId),
    inArray(auditLogs.action, [...BACKUP_ACTIONS]),
  )).orderBy(desc(auditLogs.createdAt)).limit(30);
  return NextResponse.json({ events: rows }, { headers });
}

export async function POST(request: Request) {
  const auth = await getAdminContext();
  if ("response" in auth) return auth.response;
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403, headers });
  }

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Некоректний запит." }, { status: 400, headers });
  const mode = form.get("mode");
  const password = form.get("password");
  if (typeof password !== "string" || !validateBackupPassword(password)) {
    return NextResponse.json({ error: "Пароль має містити від 10 до 128 символів." }, { status: 400, headers });
  }

  const db = getDb();
  if (mode === "create") {
    try {
      const { payload, counts } = await buildOrganizationBackup(db, auth.context.organizationId, auth.context.organizationName);
      const encrypted = encryptOrganizationBackup(payload, password);
      if (encrypted.length > MAX_FILE_SIZE) {
        await db.insert(auditLogs).values({
          organizationId: auth.context.organizationId, actorUserId: auth.context.userId,
          action: "organization_backup_create_failed", entityType: "organization_backup",
          details: { reason: "backup_file_too_large", fileSize: encrypted.length, formatVersion: 1 },
        });
        return NextResponse.json({ error: "Файл перевищує 25 МБ. Скористайтеся повним експортом через підтримку." }, { status: 413, headers });
      }
      await db.insert(auditLogs).values({
        organizationId: auth.context.organizationId, actorUserId: auth.context.userId,
        action: "organization_backup_created", entityType: "organization_backup",
        details: { fileSize: encrypted.length, counts, formatVersion: 1 },
      });
      const filename = `instructor-pro-backup-${new Date().toISOString().slice(0, 10)}.ipbackup`;
      return new NextResponse(new Uint8Array(encrypted), {
        status: 200, headers: {
          ...headers, "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Content-Length": String(encrypted.length),
        },
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Не вдалося створити резервну копію.";
      await db.insert(auditLogs).values({
        organizationId: auth.context.organizationId, actorUserId: auth.context.userId,
        action: "organization_backup_create_failed", entityType: "organization_backup",
        details: { error: message.slice(0, 300), formatVersion: 1 },
      }).catch(() => undefined);
      return NextResponse.json({ error: message }, { status: 500, headers });
    }
  }

  if (mode === "restore") {
    const file = form.get("file");
    const confirmation = form.get("confirmOrganizationName");
    if (!(file instanceof File) || file.size < 1 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Виберіть файл резервної копії до 25 МБ." }, { status: 400, headers });
    }
    if (confirmation !== auth.context.organizationName) {
      return NextResponse.json({ error: "Назва організації не збігається. Відновлення скасовано." }, { status: 400, headers });
    }
    try {
      const payload = decryptOrganizationBackup(Buffer.from(await file.arrayBuffer()), password);
      if (payload.organizationId !== auth.context.organizationId) {
        return NextResponse.json({ error: "Ця резервна копія належить іншій організації." }, { status: 403, headers });
      }
      const counts = await restoreOrganizationBackup(db, payload, auth.context.organizationId);
      await db.insert(auditLogs).values({
        organizationId: auth.context.organizationId, actorUserId: auth.context.userId,
        action: "organization_backup_restored", entityType: "organization_backup",
        details: { backupCreatedAt: payload.createdAt, counts, formatVersion: 1 },
      });
      return NextResponse.json({ restored: true, backupCreatedAt: payload.createdAt, counts }, { headers });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Не вдалося відновити резервну копію.";
      await db.insert(auditLogs).values({
        organizationId: auth.context.organizationId, actorUserId: auth.context.userId,
        action: "organization_backup_restore_failed", entityType: "organization_backup",
        details: { error: message.slice(0, 300), formatVersion: 1 },
      }).catch(() => undefined);
      return NextResponse.json({ error: message }, { status: 400, headers });
    }
  }
  return NextResponse.json({ error: "Невідома операція." }, { status: 400, headers });
}
