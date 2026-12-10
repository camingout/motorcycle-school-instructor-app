import "server-only";

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { eq, sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";

export const BACKUP_FORMAT = "instructor-pro-organization-backup";
export const BACKUP_VERSION = 1;

const backupTables = [
  ["schools", schema.schools],
  ["instructors", schema.instructors],
  ["instructorSchoolPreferences", schema.instructorSchoolPreferences],
  ["students", schema.students],
  ["lessonTypes", schema.lessonTypes],
  ["courseTemplates", schema.courseTemplates],
  ["studentCourses", schema.studentCourses],
  ["lessons", schema.lessons],
  ["payments", schema.payments],
  ["weeklySchedules", schema.weeklySchedules],
  ["scheduleIntervals", schema.scheduleIntervals],
  ["scheduleOverrides", schema.scheduleOverrides],
  ["scheduleOverrideIntervals", schema.scheduleOverrideIntervals],
  ["bookingRequests", schema.bookingRequests],
  ["mobileSyncMappings", schema.mobileSyncMappings],
  ["syncRecords", schema.syncRecords],
  ["auditLogs", schema.auditLogs],
] as const;

export type BackupPayload = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: string;
  organizationId: string;
  organizationName: string;
  tables: Record<string, Record<string, unknown>[]>;
};

function deriveKey(password: string, salt: Buffer) {
  return scryptSync(password, salt, 32);
}

export function validateBackupPassword(password: string) {
  return password.length >= 10 && password.length <= 128;
}

export async function buildOrganizationBackup(db: any, organizationId: string, organizationName: string) {
  const tables: Record<string, Record<string, unknown>[]> = {};
  await db.transaction(async (tx: any) => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
    for (const [key, table] of backupTables) {
      const rows = await tx.select().from(table).where(eq((table as any).organizationId, organizationId));
      tables[key] = rows as Record<string, unknown>[];
    }
  });
  const payload: BackupPayload = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    organizationId,
    organizationName,
    tables,
  };
  return { payload, counts: Object.fromEntries(Object.entries(tables).map(([key, rows]) => [key, rows.length])) };
}

export function encryptOrganizationBackup(payload: BackupPayload, password: string) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(password, salt), iv);
  const compressed = gzipSync(Buffer.from(JSON.stringify(payload)));
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  return Buffer.from(JSON.stringify({
    format: BACKUP_FORMAT, version: BACKUP_VERSION, kdf: "scrypt", cipher: "aes-256-gcm",
    salt: salt.toString("base64"), iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64"),
  }));
}

export function decryptOrganizationBackup(file: Buffer, password: string): BackupPayload {
  const envelope = JSON.parse(file.toString("utf8")) as Record<string, unknown>;
  if (envelope.format !== BACKUP_FORMAT || envelope.version !== BACKUP_VERSION ||
      envelope.kdf !== "scrypt" || envelope.cipher !== "aes-256-gcm" ||
      typeof envelope.salt !== "string" || typeof envelope.iv !== "string" ||
      typeof envelope.authTag !== "string" || typeof envelope.ciphertext !== "string") {
    throw new Error("Непідтримуваний формат резервної копії.");
  }
  const salt = Buffer.from(envelope.salt, "base64");
  const iv = Buffer.from(envelope.iv, "base64");
  const authTag = Buffer.from(envelope.authTag, "base64");
  const ciphertext = Buffer.from(envelope.ciphertext, "base64");
  if (salt.length !== 16 || iv.length !== 12 || authTag.length !== 16 || ciphertext.length > 25 * 1024 * 1024) {
    throw new Error("Файл резервної копії пошкоджений або завеликий.");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(password, salt), iv);
    decipher.setAuthTag(authTag);
    const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const payload = JSON.parse(gunzipSync(compressed, { maxOutputLength: 100 * 1024 * 1024 }).toString("utf8")) as BackupPayload;
    if (payload.format !== BACKUP_FORMAT || payload.version !== BACKUP_VERSION ||
        typeof payload.organizationId !== "string" || typeof payload.organizationName !== "string" ||
        typeof payload.createdAt !== "string" || !payload.tables || typeof payload.tables !== "object") {
      throw new Error("Невірний вміст резервної копії.");
    }
    return payload;
  } catch {
    throw new Error("Не вдалося розшифрувати резервну копію. Перевірте пароль і цілісність файлу.");
  }
}

export async function restoreOrganizationBackup(db: any, payload: BackupPayload, organizationId: string) {
  const counts: Record<string, number> = {};
  await db.transaction(async (tx: any) => {
    for (const [key, table] of backupTables) {
      const rows = payload.tables[key];
      if (!Array.isArray(rows)) throw new Error(`У резервній копії відсутня таблиця ${key}.`);
      if (rows.length > 100000 || rows.some(row => !row || typeof row !== "object" ||
          row.organizationId !== organizationId || typeof row.id !== "string")) {
        throw new Error(`Дані таблиці ${key} не відповідають вибраній організації.`);
      }
      if (rows.length) {
        const first = rows[0] as Record<string, unknown>;
        const normalizedRows = rows.map(row => Object.fromEntries(Object.entries(row).map(([column, value]) => {
          const dbColumn = (table as any)[column];
          return [column, value !== null && typeof value === "string" && dbColumn?.dataType === "date"
            ? new Date(value) : value];
        })));
        const set = Object.fromEntries(Object.keys(first)
          .filter(column => column !== "id" && column !== "organizationId" && column !== "createdAt")
          .map(column => [column, sql.raw(`excluded."${(table as any)[column].name}"`)]));
        await tx.insert(table as any).values(normalizedRows as any)
          .onConflictDoUpdate({ target: (table as any).id, set: set as any });
      }
      counts[key] = rows.length;
    }
  });
  return counts;
}
