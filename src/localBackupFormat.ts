export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_APP_ID = 'com.motoinstructor.app';
export const BACKUP_DATA_KEYS = [
  'moto-instructor-lessons-v1',
  'moto-instructor-students-v1',
  'instructor-pro-course-payments-v1',
  'moto-instructor-schools-v1',
  'moto-instructor-lesson-types-v1',
  'moto-instructor-course-templates-v1',
  'moto-instructor-cleared-school-catalogs-v1',
  'moto-instructor-theme-v1',
  'moto-instructor-personal-slot-step-v1',
  'moto-instructor-personal-display-range-v1',
  'moto-instructor-ui-language-v1',
] as const;

export type BackupDataKey = typeof BACKUP_DATA_KEYS[number];
export type BackupPayload = Record<BackupDataKey, string | null>;
export type BackupRecordCounts = Record<BackupDataKey, number>;
export type BackupArchive = {
  formatVersion: number; appId: string; createdAt: string; payload: BackupPayload;
  recordCounts: BackupRecordCounts; totalRecords: number; checksum: string;
};

const JSON_KEYS = new Set<BackupDataKey>([
  'moto-instructor-lessons-v1', 'moto-instructor-students-v1', 'instructor-pro-course-payments-v1',
  'moto-instructor-schools-v1', 'moto-instructor-lesson-types-v1', 'moto-instructor-course-templates-v1',
  'moto-instructor-cleared-school-catalogs-v1', 'moto-instructor-personal-display-range-v1',
]);

function stablePayload(input: Record<string, string | null>): BackupPayload {
  return Object.fromEntries([...BACKUP_DATA_KEYS].sort().map((key) => [key, input[key] ?? null])) as BackupPayload;
}

export function crc32(value: string): string {
  let crc = 0xffffffff;
  for (let i = 0; i < value.length; i += 1) {
    crc ^= value.charCodeAt(i);
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

function countValue(raw: string | null): number {
  if (raw === null || raw === '') return 0;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.length;
    if (parsed && typeof parsed === 'object') return Object.keys(parsed).length;
    return 1;
  } catch { return 1; }
}

export function countBackupRecords(payload: Record<string, string | null>): BackupRecordCounts {
  return Object.fromEntries(BACKUP_DATA_KEYS.map((key) => [key, countValue(payload[key] ?? null)])) as BackupRecordCounts;
}

function checksumSource(value: Omit<BackupArchive, 'checksum'>): string {
  return JSON.stringify({
    formatVersion: value.formatVersion, appId: value.appId, createdAt: value.createdAt,
    payload: stablePayload(value.payload), recordCounts: value.recordCounts, totalRecords: value.totalRecords,
  });
}

export function createBackupArchive(input: Record<string, string | null>, createdAt = new Date().toISOString()): BackupArchive {
  const payload = stablePayload(input);
  for (const key of JSON_KEYS) {
    if (payload[key] !== null) {
      try { JSON.parse(payload[key] as string); } catch { throw new Error('Invalid JSON in backup key: ' + key); }
    }
  }
  const recordCounts = countBackupRecords(payload);
  const unsigned = {
    formatVersion: BACKUP_FORMAT_VERSION, appId: BACKUP_APP_ID, createdAt, payload, recordCounts,
    totalRecords: Object.values(recordCounts).reduce((sum, count) => sum + count, 0),
  };
  return { ...unsigned, checksum: crc32(checksumSource(unsigned)) };
}

export function parseBackupArchive(raw: string): BackupArchive {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error('Backup file is not valid JSON.'); }
  if (!value || typeof value !== 'object') throw new Error('Backup file has an invalid structure.');
  const candidate = value as Partial<BackupArchive>;
  if (candidate.formatVersion !== BACKUP_FORMAT_VERSION || candidate.appId !== BACKUP_APP_ID) throw new Error('Unsupported backup format or application.');
  if (typeof candidate.createdAt !== 'string' || !Number.isFinite(Date.parse(candidate.createdAt))) throw new Error('Backup timestamp is invalid.');
  if (!candidate.payload || typeof candidate.payload !== 'object' || Array.isArray(candidate.payload)) throw new Error('Backup data is missing.');
  const source = candidate.payload as Record<string, unknown>;
  const allowed = new Set<string>(BACKUP_DATA_KEYS);
  if (Object.keys(source).length !== BACKUP_DATA_KEYS.length || Object.keys(source).some((key) => !allowed.has(key))) {
    throw new Error('Backup does not contain the complete supported local data set.');
  }
  for (const key of BACKUP_DATA_KEYS) {
    if (source[key] !== null && typeof source[key] !== 'string') throw new Error('Invalid backup value: ' + key);
  }
  const payload = stablePayload(source as Record<string, string | null>);
  for (const key of JSON_KEYS) {
    if (payload[key] !== null) {
      try { JSON.parse(payload[key] as string); } catch { throw new Error('Invalid JSON in backup key: ' + key); }
    }
  }
  if (!candidate.recordCounts || typeof candidate.recordCounts !== 'object' || typeof candidate.totalRecords !== 'number') {
    throw new Error('Backup record summary is invalid.');
  }
  const declared = {
    formatVersion: BACKUP_FORMAT_VERSION, appId: BACKUP_APP_ID, createdAt: candidate.createdAt,
    payload, recordCounts: candidate.recordCounts, totalRecords: candidate.totalRecords,
  } as Omit<BackupArchive, 'checksum'>;
  const checksum = crc32(checksumSource(declared));
  if (candidate.checksum !== checksum) throw new Error('Backup integrity check failed. The file may be damaged or modified.');
  const recordCounts = countBackupRecords(payload);
  const totalRecords = Object.values(recordCounts).reduce((sum, count) => sum + count, 0);
  if (JSON.stringify(candidate.recordCounts) !== JSON.stringify(recordCounts) || candidate.totalRecords !== totalRecords) {
    throw new Error('Backup record summary is invalid.');
  }
  const unsigned = { formatVersion: BACKUP_FORMAT_VERSION, appId: BACKUP_APP_ID, createdAt: candidate.createdAt, payload, recordCounts, totalRecords };
  return { ...unsigned, checksum };
}

export function shouldCreateCatchUpDaily(dailyDates: string[], now: Date): boolean {
  if (dailyDates.length === 0) return true;
  const yesterday = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const newest = [...dailyDates].sort().pop();
  return Boolean(newest && newest < yesterday);
}

export function localDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

export function dailyBackupFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = pad(date.getHours()) + pad(date.getMinutes()) + pad(date.getSeconds()) + String(date.getMilliseconds()).padStart(3, '0');
  return 'MotoInstructor-daily-' + localDateKey(date) + '-' + stamp + '.mibackup';
}

export function monthlyBackupFileName(date: Date): string {
  return 'MotoInstructor-monthly-' + date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '.mibackup';
}

export function dailyDateFromFileName(name: string): string | null {
  return name.match(/^MotoInstructor-daily-(\\d{4}-\\d{2}-\\d{2})-\\d{9}\\.mibackup$/)?.[1] ?? null;
}

export function monthlyMonthFromFileName(name: string): string | null {
  return name.match(/^MotoInstructor-monthly-(\\d{4}-\\d{2})(?:-recovery-\\d{9})?\\.mibackup$/)?.[1] ?? null;
}

export function isMotoInstructorBackupFile(name: string): boolean {
  return /^MotoInstructor-(daily-\\d{4}-\\d{2}-\\d{2}-\\d{9}|monthly-\\d{4}-\\d{2}(?:-recovery-\\d{9})?|export-\\d{4}-\\d{2}-\\d{2}-\\d{9})\\.mibackup$/.test(name);
}
