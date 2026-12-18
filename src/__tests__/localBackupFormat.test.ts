import { BACKUP_DATA_KEYS, createBackupArchive, crc32, dailyBackupFileName, dailyDateFromFileName, monthlyBackupFileName, monthlyMonthFromFileName, parseBackupArchive, shouldCreateCatchUpDaily } from '../localBackupFormat';

const emptyPayload = () => Object.fromEntries(BACKUP_DATA_KEYS.map((key) => [key, null]));

describe('local backup archive format', () => {
  test('CRC-32 matches the standard test vector', () => expect(crc32('123456789')).toBe('cbf43926'));
  test('round-trips the explicit whitelist and counts', () => {
    const payload = emptyPayload();
    payload['moto-instructor-lessons-v1'] = JSON.stringify([{id:'a'},{id:'b'}]);
    payload['moto-instructor-students-v1'] = JSON.stringify([{id:'s'}]);
    const archive = createBackupArchive(payload, '2026-12-18T20:00:00.000Z');
    const parsed = parseBackupArchive(JSON.stringify(archive));
    expect(parsed.payload).toEqual(payload);
    expect(parsed.recordCounts['moto-instructor-lessons-v1']).toBe(2);
    expect(parsed.recordCounts['moto-instructor-students-v1']).toBe(1);
  });
  test('rejects truncated or structurally incomplete archives', () => {
    expect(() => parseBackupArchive('{"formatVersion":1')).toThrow(/valid JSON/i);
    const archive = createBackupArchive(emptyPayload(), '2026-12-18T20:00:00.000Z');
    const incomplete = {...archive, recordCounts: {...archive.recordCounts, 'moto-instructor-lessons-v1': 1}};
    expect(() => parseBackupArchive(JSON.stringify(incomplete))).toThrow(/integrity|summary/i);
  });
  test('rejects a changed payload', () => {
    const archive = createBackupArchive(emptyPayload(), '2026-12-18T20:00:00.000Z');
    const changed = {...archive,payload:{...archive.payload,'moto-instructor-theme-v1':'dark'}};
    expect(() => parseBackupArchive(JSON.stringify(changed))).toThrow(/integrity/i);
  });
  test('rejects missing keys and secrets', () => {
    const archive = createBackupArchive(emptyPayload(), '2026-12-18T20:00:00.000Z');
    const missing = {...archive,payload:{...archive.payload}};
    delete missing.payload['moto-instructor-students-v1'];
    expect(() => parseBackupArchive(JSON.stringify(missing))).toThrow(/complete/i);
    const extra = {...archive,payload:{...archive.payload,'instructor-pro-mobile-session-v1':'secret'}};
    expect(() => parseBackupArchive(JSON.stringify(extra))).toThrow(/complete/i);
  });
  test('creates a baseline backup on first launch when automatic backup is enabled', () => {
    expect(shouldCreateCatchUpDaily([], new Date(2026, 11, 18, 10, 0))).toBe(true);
  });
  test('catches up when the latest daily archive is older than yesterday', () => {
    expect(shouldCreateCatchUpDaily(['2026-12-15'], new Date(2026, 11, 18, 10, 0))).toBe(true);
    expect(shouldCreateCatchUpDaily(['2026-12-17'], new Date(2026, 11, 18, 10, 0))).toBe(false);
  });
  test('creates sortable daily and monthly file names', () => {
    const date = new Date(2026,11,18,23,4,5,6);
    const daily = dailyBackupFileName(date);
    expect(daily).toBe('MotoInstructor-daily-2026-12-18-230405006.mibackup');
    expect(dailyDateFromFileName(daily)).toBe('2026-12-18');
    expect(monthlyBackupFileName(date)).toBe('MotoInstructor-monthly-2026-12.mibackup');
    expect(monthlyMonthFromFileName('MotoInstructor-monthly-2026-12-recovery-230405006.mibackup')).toBe('2026-12');
  });
});
