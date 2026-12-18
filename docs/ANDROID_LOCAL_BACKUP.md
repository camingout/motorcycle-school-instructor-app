# Android local backup (Expo SDK 51)

The explicit whitelist in `src/localBackupFormat.ts` includes lessons, students, course payments, schools, lesson types, course templates, cleared-catalog markers, theme, personal calendar settings, and interface language. Authentication sessions, Google tokens, server-calendar caches, sync queues, and OS notification identifiers are excluded.

Archives are JSON-based `.mibackup` files with a format version, timestamp, record counts, and CRC-32 integrity check. CRC-32 detects accidental corruption; it is not encryption or a cryptographic authenticity signature. Archives are readable and may contain personal student information. Keep exported files and the device secure.

## Storage and scheduling

- Android Storage Access Framework grants access to Documents; the app creates/uses `Documents/MotoInstructor/Backup`.
- Daily backup is eligible after 23:00. Android may defer the task; this is not an exact alarm.
- The latest seven valid daily archives are retained. Cleanup occurs only after a new archive is written and read back successfully. Truncated/corrupt daily files do not count toward the seven or block catch-up; an invalid current-month archive is replaced when a valid monthly copy is created.
- One monthly archive per month is retained indefinitely and is not affected by daily rotation.
- If an established daily series missed the previous day, the app catches up on the next launch.
- Background Fetch uses `startOnBoot: true` and `stopOnTerminate: false`. Android force-stop and vendor battery controls may still suspend execution until the app is opened.
- Archive files survive uninstall in shared Documents storage. The SAF permission may need to be granted again after reinstall.

## Restore and device test checklist

The app validates format, whitelist, JSON values, and checksum before showing the archive date and record count. Restore replaces local data only after confirmation. AsyncStorage is snapshotted first and a best-effort rollback is attempted if applying the restore fails.

1. Select Documents and confirm the app creates the target subfolders.
2. Create a manual backup while offline and verify the file in Documents/MotoInstructor/Backup.
3. Close/reopen the app and confirm the folder and archive list remain available.
4. Create more than seven daily archives; verify only the latest seven daily archives remain.
5. Verify monthly archives are not removed by daily rotation.
6. Enable automatic backup and verify registration/catch-up. Do not expect execution exactly at 23:00.
7. Restore an older archive after adding newer records; verify lessons, students, courses/payments, directories, and settings.
8. Modify a copy of an archive and verify validation blocks restore.
9. After uninstall/reinstall, reselect Documents and restore an existing archive.
10. Install an APK update over the existing app and verify existing AsyncStorage data remains intact.

## SDK 51 dependencies

- `expo-file-system ~17.0.1` (already present transitively);
- `expo-task-manager ~11.8.2`;
- `expo-background-fetch ~12.0.1`.

No SDK migration, cloud backup, server database change, or Production deployment is part of this feature.
