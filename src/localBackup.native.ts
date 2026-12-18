import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import * as BackgroundFetch from 'expo-background-fetch';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import {
  BACKUP_DATA_KEYS, BackupArchive, BackupPayload, createBackupArchive, dailyBackupFileName,
  dailyDateFromFileName, isMotoInstructorBackupFile, localDateKey, monthlyBackupFileName, monthlyMonthFromFileName, parseBackupArchive,
  shouldCreateCatchUpDaily,
} from './localBackupFormat';
import { dailyBackupsToDelete } from './localBackupRetention';

const FOLDER_KEY = 'moto-instructor-backup-folder-uri-v1';
const AUTO_KEY = 'moto-instructor-backup-auto-enabled-v1';
const LAST_KEY = 'moto-instructor-backup-last-success-v1';
const TASK_NAME = 'motoinstructor-local-backup-v1';
const MIME_TYPE = 'application/vnd.motoinstructor.backup+json';
const DAILY_RETENTION = 7;

export type BackupFileEntry = { uri: string; name: string };
export type BackupLastSuccess = { createdAt: string; dailyDate: string; fileName: string; totalRecords: number; recordCounts: Record<string, number> };

function saf() {
  if (Platform.OS !== 'android') throw new Error('Local backup is available on Android only.');
  return FileSystem.StorageAccessFramework;
}
function decode(value: string) { try { return decodeURIComponent(value); } catch { return value; } }
function uriName(uri: string) { return decode(uri).split('/').filter(Boolean).pop() || uri.split('%2F').pop() || uri; }

async function findOrCreateDirectory(parent: string, name: string): Promise<string> {
  const api = saf();
  const children = await api.readDirectoryAsync(parent);
  const found = children.find((uri) => uriName(uri) === name || decode(uri).endsWith('/' + name));
  if (found) return found;
  try { return await api.makeDirectoryAsync(parent, name); }
  catch (error) {
    const refreshed = await api.readDirectoryAsync(parent);
    const raced = refreshed.find((uri) => uriName(uri) === name || decode(uri).endsWith('/' + name));
    if (raced) return raced;
    throw error;
  }
}

export async function selectBackupFolder(): Promise<string | null> {
  const api = saf();
  const result = await api.requestDirectoryPermissionsAsync(api.getUriForDirectoryInRoot('Documents'));
  if (!result.granted || !result.directoryUri) return null;
  const appFolder = await findOrCreateDirectory(result.directoryUri, 'MotoInstructor');
  const backupFolder = await findOrCreateDirectory(appFolder, 'Backup');
  await AsyncStorage.setItem(FOLDER_KEY, backupFolder);
  return backupFolder;
}

export const getBackupFolderUri = () => AsyncStorage.getItem(FOLDER_KEY);
export const getAutoBackupEnabled = async () => (await AsyncStorage.getItem(AUTO_KEY)) === 'true';

export async function getLastBackupSuccess(): Promise<BackupLastSuccess | null> {
  const raw = await AsyncStorage.getItem(LAST_KEY);
  if (!raw) return null;
  try { const value = JSON.parse(raw) as BackupLastSuccess; return value && typeof value.createdAt === 'string' ? value : null; }
  catch { return null; }
}

async function listFolder(folder: string): Promise<BackupFileEntry[]> {
  return (await saf().readDirectoryAsync(folder))
    .map((uri) => ({ uri, name: uriName(uri) }))
    .filter((entry) => isMotoInstructorBackupFile(entry.name))
    .sort((a, b) => b.name.localeCompare(a.name));
}
export async function listBackupFiles(): Promise<BackupFileEntry[]> {
  const folder = await getBackupFolderUri();
  return folder ? listFolder(folder) : [];
}

async function readPayload(): Promise<BackupPayload> {
  const payload = {} as BackupPayload;
  for (const [key, value] of await AsyncStorage.multiGet([...BACKUP_DATA_KEYS])) payload[key as keyof BackupPayload] = value;
  return payload;
}

async function writeVerified(folder: string, name: string, archive: BackupArchive): Promise<void> {
  const api = saf();
  let uri: string | null = null;
  try {
    uri = await api.createFileAsync(folder, name, MIME_TYPE);
    await api.writeAsStringAsync(uri, JSON.stringify(archive), { encoding: FileSystem.EncodingType.UTF8 });
    const verified = parseBackupArchive(await api.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 }));
    if (verified.checksum !== archive.checksum || verified.createdAt !== archive.createdAt) throw new Error('Backup verification failed.');
  } catch (error) {
    if (uri) await api.deleteAsync(uri, { idempotent: true }).catch(() => {});
    throw error;
  }
}

async function listValidBackupFiles(folder: string): Promise<BackupFileEntry[]> {
  const api = saf();
  const valid: BackupFileEntry[] = [];
  for (const file of await listFolder(folder)) {
    // A directory listing alone is not proof that a backup finished writing.
    // Read errors are propagated; only a successfully read but invalid archive is skipped.
    const raw = await api.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.UTF8 });
    try {
      parseBackupArchive(raw);
      valid.push(file);
    } catch {
      // Keep damaged files visible in Settings, but never count them for scheduling or retention.
    }
  }
  return valid;
}

async function cleanupDaily(folder: string): Promise<void> {
  const daily = await listValidBackupFiles(folder);
  for (const old of dailyBackupsToDelete(daily, DAILY_RETENTION)) {
    await saf().deleteAsync(old.uri, { idempotent: true });
  }
}

async function createDaily(folder: string, now: Date): Promise<BackupLastSuccess> {
  const archive = createBackupArchive(await readPayload(), now.toISOString());
  const fileName = dailyBackupFileName(now);
  await writeVerified(folder, fileName, archive);
  const meta = { createdAt: archive.createdAt, dailyDate: localDateKey(now), fileName, totalRecords: archive.totalRecords, recordCounts: archive.recordCounts };
  await AsyncStorage.setItem(LAST_KEY, JSON.stringify(meta));
  await cleanupDaily(folder).catch(() => {});
  return meta;
}

async function createMonthlyIfMissing(folder: string, now: Date): Promise<void> {
  const month = localDateKey(now).slice(0, 7);
  const valid = await listValidBackupFiles(folder);
  if (valid.some((file) => monthlyMonthFromFileName(file.name) === month)) return;

  const monthlyFiles = (await listFolder(folder)).filter((file) => monthlyMonthFromFileName(file.name) === month);
  const baseName = monthlyBackupFileName(now);
  // Preserve a damaged archive until its replacement has been fully written and verified.
  const fileName = monthlyFiles.length
    ? baseName.replace('.mibackup', '-recovery-' + baseNameStamp(now) + '.mibackup')
    : baseName;
  await writeVerified(folder, fileName, createBackupArchive(await readPayload(), now.toISOString()));
}

function baseNameStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return pad(date.getHours()) + pad(date.getMinutes()) + pad(date.getSeconds()) + String(date.getMilliseconds()).padStart(3, '0');
}

export async function createBackupNow(): Promise<BackupLastSuccess> {
  const folder = await getBackupFolderUri();
  if (!folder) throw new Error('Select Documents/MotoInstructor/Backup first.');
  const now = new Date();
  const result = await createDaily(folder, now);
  await createMonthlyIfMissing(folder, now);
  return result;
}

async function automaticIfDue(): Promise<boolean> {
  if (!(await getAutoBackupEnabled())) return false;
  const folder = await getBackupFolderUri();
  if (!folder) return false;
  const now = new Date();
  const files = await listValidBackupFiles(folder);
  let createdDaily = false;
  if (now.getHours() >= 23) {
    const today = localDateKey(now);
    if (!files.some((file) => dailyDateFromFileName(file.name) === today)) {
      await createDaily(folder, now);
      createdDaily = true;
    }
  }
  const currentMonth = localDateKey(now).slice(0, 7);
  const hasDailyThisMonth = files.some((file) => dailyDateFromFileName(file.name)?.startsWith(currentMonth));
  if (createdDaily || hasDailyThisMonth || now.getHours() >= 23) await createMonthlyIfMissing(folder, now);
  return createdDaily;
}

async function catchUpMissedDaily(): Promise<void> {
  if (!(await getAutoBackupEnabled())) return;
  const folder = await getBackupFolderUri();
  if (!folder) return;
  const now = new Date();
  const dates = (await listValidBackupFiles(folder)).map((file) => dailyDateFromFileName(file.name)).filter((date): date is string => Boolean(date));
  if (shouldCreateCatchUpDaily(dates, now)) await createDaily(folder, now);
  await automaticIfDue();
  const currentMonth = localDateKey(now).slice(0, 7);
  const refreshed = await listValidBackupFiles(folder);
  if (refreshed.some((file) => dailyDateFromFileName(file.name)?.startsWith(currentMonth))) {
    await createMonthlyIfMissing(folder, now);
  }
}

TaskManager.defineTask(TASK_NAME, async () => {
  try {
    return (await automaticIfDue()) ? BackgroundFetch.BackgroundFetchResult.NewData : BackgroundFetch.BackgroundFetchResult.NoData;
  } catch { return BackgroundFetch.BackgroundFetchResult.Failed; }
});

export async function setAutoBackupEnabled(enabled: boolean): Promise<void> {
  if (enabled && !(await getBackupFolderUri())) throw new Error('Select the backup folder before enabling automatic backups.');
  await AsyncStorage.setItem(AUTO_KEY, enabled ? 'true' : 'false');
  const registered = await TaskManager.isTaskRegisteredAsync(TASK_NAME);
  if (enabled && !registered) {
    await BackgroundFetch.registerTaskAsync(TASK_NAME, { minimumInterval: 15 * 60, startOnBoot: true, stopOnTerminate: false });
  } else if (!enabled && registered) await BackgroundFetch.unregisterTaskAsync(TASK_NAME);
}

export async function initializeLocalBackup(): Promise<void> {
  if (Platform.OS !== 'android' || !(await getAutoBackupEnabled())) return;
  if (!(await TaskManager.isTaskRegisteredAsync(TASK_NAME))) {
    await BackgroundFetch.registerTaskAsync(TASK_NAME, { minimumInterval: 15 * 60, startOnBoot: true, stopOnTerminate: false });
  }
  await catchUpMissedDaily();
}

export async function exportBackupToUserFolder(): Promise<string | null> {
  const api = saf();
  const result = await api.requestDirectoryPermissionsAsync(api.getUriForDirectoryInRoot('Documents'));
  if (!result.granted || !result.directoryUri) return null;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + String(now.getMilliseconds()).padStart(3, '0');
  const name = 'MotoInstructor-export-' + localDateKey(now) + '-' + stamp + '.mibackup';
  await writeVerified(result.directoryUri, name, createBackupArchive(await readPayload(), now.toISOString()));
  return name;
}

export async function inspectBackupFile(uri: string): Promise<BackupArchive> {
  return parseBackupArchive(await saf().readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 }));
}

export async function restoreBackupFile(uri: string): Promise<BackupPayload> {
  const archive = await inspectBackupFile(uri);
  const previous = await AsyncStorage.multiGet([...BACKUP_DATA_KEYS]);
  const writes = BACKUP_DATA_KEYS.filter((key) => archive.payload[key] !== null).map((key) => [key, archive.payload[key] as string] as [string, string]);
  const removals = BACKUP_DATA_KEYS.filter((key) => archive.payload[key] === null);
  try {
    if (writes.length) await AsyncStorage.multiSet(writes);
    if (removals.length) await AsyncStorage.multiRemove(removals);
  } catch (error) {
    const rollbackWrites = previous.filter((item): item is [string, string] => item[1] !== null).map(([key, value]) => [key, value] as [string, string]);
    const rollbackRemovals = previous.filter((item) => item[1] === null).map(([key]) => key);
    try {
      if (rollbackWrites.length) await AsyncStorage.multiSet(rollbackWrites);
      if (rollbackRemovals.length) await AsyncStorage.multiRemove(rollbackRemovals);
    } catch { throw new Error('Restore failed and automatic rollback was incomplete. Keep the app open and contact support.'); }
    throw error;
  }
  return archive.payload;
}
