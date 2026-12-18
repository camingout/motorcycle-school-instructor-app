import { useEffect } from 'react';
import { initializeLocalBackup } from './localBackup.native';
export default function LocalBackupBootstrap() {
  useEffect(() => { void initializeLocalBackup().catch(() => {}); }, []);
  return null;
}
