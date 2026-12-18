/** Pure retention policy for local backup archives. */
export type NamedBackupFile = { name: string };

/**
 * Return valid daily archives that should be removed after a new archive has
 * been successfully written. Names are sortable by their embedded local date
 * and timestamp. Monthly and export archives are never selected.
 */
export function dailyBackupsToDelete<T extends NamedBackupFile>(
  files: T[],
  keep = 7,
): T[] {
  const safeKeep = Math.max(0, Math.floor(keep));
  const daily = files
    .filter((file) => /^MotoInstructor-daily-\\d{4}-\\d{2}-\\d{2}-\\d{9}\\.mibackup$/.test(file.name))
    .sort((a, b) => b.name.localeCompare(a.name));
  return daily.slice(safeKeep);
}
