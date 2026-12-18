import React from 'react';
import type { BackupPayload } from './localBackupFormat';
type Props = { palette: { panel: string; border: string; text: string; muted: string; input: string }; isDark: boolean; onRestored: (payload: BackupPayload) => void };
export default function LocalBackupSettings(_props: Props) { return null; }
