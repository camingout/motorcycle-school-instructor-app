import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, Switch, Text, View } from 'react-native';
import { getLocale } from './i18n';
import {
  BackupFileEntry, BackupLastSuccess, createBackupNow, exportBackupToUserFolder,
  getAutoBackupEnabled, getBackupFolderUri, getLastBackupSuccess, inspectBackupFile,
  listBackupFiles, restoreBackupFile, selectBackupFolder, setAutoBackupEnabled,
} from './localBackup.native';
import { BackupPayload } from './localBackupFormat';

type Palette = { panel: string; border: string; text: string; muted: string; input: string };
type Props = { palette: Palette; isDark: boolean; onRestored: (payload: BackupPayload) => void };
const tr = (uk: string, en: string, ru: string) => getLocale() === 'uk-UA' ? uk : getLocale() === 'ru-RU' ? ru : en;

export default function LocalBackupSettings({ palette, isDark, onRestored }: Props) {
  const [folder, setFolder] = useState<string | null>(null);
  const [automatic, setAutomatic] = useState(false);
  const [last, setLast] = useState<BackupLastSuccess | null>(null);
  const [files, setFiles] = useState<BackupFileEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const [folderUri, enabled, lastSuccess, backupFiles] = await Promise.all([getBackupFolderUri(), getAutoBackupEnabled(), getLastBackupSuccess(), listBackupFiles()]);
    setFolder(folderUri); setAutomatic(enabled); setLast(lastSuccess); setFiles(backupFiles);
  }, []);
  useEffect(() => { if (Platform.OS === 'android') void refresh().catch(() => {}); }, [refresh]);

  const showError = (error: unknown) => Alert.alert(tr('Помилка резервування','Backup error','Ошибка резервного копирования'), error instanceof Error ? error.message : tr('Не вдалося виконати дію.','The operation failed.','Не удалось выполнить действие.'));
  const chooseFolder = async () => {
    setBusy(true);
    try {
      const selected = await selectBackupFolder();
      if (selected) {
        await refresh();
        Alert.alert(tr('Папку резервування підключено','Backup folder connected','Папка резервного копирования подключена'),
          tr('Файли зберігатимуться в Документи/MotoInstructor/Backup. Після видалення додатка файли залишаться на пристрої.','Files will be stored in Documents/MotoInstructor/Backup and remain after uninstalling the app.','Файлы будут храниться в Документы/MotoInstructor/Backup и останутся после удаления приложения.'));
      }
    } catch (error) { showError(error); } finally { setBusy(false); }
  };
  const toggleAutomatic = async (enabled: boolean) => {
    if (enabled && !folder) {
      Alert.alert(tr('Спочатку оберіть папку','Choose a folder first','Сначала выберите папку'), tr('Для автоматичного резервування потрібен доступ до Документи/MotoInstructor/Backup.','Automatic backup needs access to Documents/MotoInstructor/Backup.','Для автоматического резервирования нужен доступ к Документы/MotoInstructor/Backup.'));
      return;
    }
    setBusy(true);
    try { await setAutoBackupEnabled(enabled); setAutomatic(enabled); } catch (error) { showError(error); } finally { setBusy(false); }
  };
  const createNow = async () => {
    setBusy(true);
    try {
      const result = await createBackupNow(); await refresh();
      Alert.alert(tr('Резервну копію створено','Backup created','Резервная копия создана'), `${tr('Записів у копії','Records in backup','Записей в копии')}: ${result.totalRecords}\n${result.fileName}`);
    } catch (error) { showError(error); } finally { setBusy(false); }
  };
  const exportNow = async () => {
    setBusy(true);
    try {
      const name = await exportBackupToUserFolder();
      if (name) Alert.alert(tr('Експорт завершено','Export completed','Экспорт завершён'), `${tr('Файл збережено','File saved','Файл сохранён')}: ${name}`);
    } catch (error) { showError(error); } finally { setBusy(false); }
  };
  const restore = async (file: BackupFileEntry) => {
    setBusy(true);
    try {
      const preview = await inspectBackupFile(file.uri);
      setBusy(false);
      Alert.alert(tr('Відновити резервну копію?','Restore this backup?','Восстановить резервную копию?'),
        `${new Date(preview.createdAt).toLocaleString(getLocale())}\n${tr('Записів','Records','Записей')}: ${preview.totalRecords}\n\n${tr('Поточні локальні дані буде замінено. Перед продовженням переконайтеся, що маєте актуальну копію.','Current local data will be replaced. Make sure you have a recent backup before continuing.','Текущие локальные данные будут заменены. Перед продолжением убедитесь, что у вас есть актуальная копия.')}`,
        [
          { text: tr('Скасувати','Cancel','Отмена'), style: 'cancel' },
          { text: tr('Відновити','Restore','Восстановить'), style: 'destructive', onPress: () => {
            void (async () => {
              setBusy(true);
              try {
                const payload = await restoreBackupFile(file.uri);
                onRestored(payload); await refresh();
                Alert.alert(tr('Відновлення завершено','Restore completed','Восстановление завершено'), tr('Локальні дані відновлено. Перевірте заняття та довідники.','Local data restored. Review lessons and directories.','Локальные данные восстановлены. Проверьте занятия и справочники.'));
              } catch (error) { showError(error); } finally { setBusy(false); }
            })();
          } },
        ]);
    } catch (error) { showError(error); setBusy(false); }
  };

  if (Platform.OS !== 'android') return null;
  const sectionTitle = { fontSize: 14, fontWeight: '900' as const, color: palette.text, marginTop: 22, marginBottom: 8 };
  const buttonStyle = { borderWidth: 1, borderColor: palette.border, borderRadius: 10, backgroundColor: palette.input, paddingVertical: 11, paddingHorizontal: 12, alignItems: 'center' as const, justifyContent: 'center' as const };
  const buttonText = { fontSize: 12, fontWeight: '800' as const, color: palette.text, textAlign: 'center' as const };
  return <View style={{ marginTop: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: palette.border }}>
    <Text style={sectionTitle}>{tr('Локальні архіви','Local archives','Локальные архивы')}</Text>
    <Text style={{ color: palette.muted, fontSize: 11, lineHeight: 17, marginBottom: 10 }}>{tr('Локальні архіви містять заняття, учнів, курси, оплати, довідники та налаштування. Файли не шифруються — зберігайте їх у безпечному місці.','Local archives include lessons, students, courses, payments, directories and settings. Files are not encrypted; keep them safe.','Локальные архивы содержат занятия, учеников, курсы, платежи, справочники и настройки. Файлы не зашифрованы — храните их в безопасном месте.')}</Text>
    <View style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 10, padding: 11, backgroundColor: palette.input, gap: 7 }}>
      <Text style={{ color: palette.text, fontSize: 12, fontWeight: '800' }}>{folder ? tr('Папка: Документи/MotoInstructor/Backup','Folder: Documents/MotoInstructor/Backup','Папка: Документы/MotoInstructor/Backup') : tr('Папку ще не вибрано','No folder selected','Папка ещё не выбрана')}</Text>
      <Pressable disabled={busy} onPress={chooseFolder} style={[buttonStyle,{backgroundColor:palette.panel,opacity:busy?0.5:1}]}><Text style={buttonText}>{tr('Обрати папку резервування','Choose backup folder','Выбрать папку резервирования')}</Text></Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={{ color: palette.text, fontSize: 12, fontWeight: '800' }}>{tr('Автоматично щодня після 23:00','Automatic daily backup after 23:00','Автоматически ежедневно после 23:00')}</Text>
          <Text style={{ color: palette.muted, fontSize: 10, lineHeight: 15 }}>{tr('Android може відкласти запуск. Пропущену копію буде надолужено при наступному відкритті додатка.','Android may defer the task. A missed backup is caught up when the app is opened again.','Android может отложить запуск. Пропущенная копия будет создана при следующем открытии приложения.')}</Text>
        </View>
        <Switch value={automatic} onValueChange={toggleAutomatic} disabled={busy || !folder} trackColor={{ false: isDark ? '#555B66' : undefined, true: '#176B55' }} />
      </View>
    </View>
    <Text style={{ color: palette.muted, fontSize: 11, marginTop: 8, marginBottom: 8 }}>{last ? `${tr('Остання копія','Last backup','Последняя копия')}: ${new Date(last.createdAt).toLocaleString(getLocale())} · ${last.totalRecords} ${tr('записів','records','записей')}` : tr('Резервних копій ще немає.','No backups yet.','Резервных копий пока нет.')}</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pressable disabled={busy || !folder} onPress={createNow} style={[buttonStyle,{flex:1,opacity:busy||!folder?0.45:1}]}><Text style={buttonText}>{tr('Створити зараз','Back up now','Создать сейчас')}</Text></Pressable>
      <Pressable disabled={busy} onPress={exportNow} style={[buttonStyle,{flex:1,opacity:busy?0.45:1}]}><Text style={buttonText}>{tr('Експортувати','Export','Экспортировать')}</Text></Pressable>
    </View>
    <Text style={sectionTitle}>{tr('Відновлення з копії','Restore from backup','Восстановление из копии')}</Text>
    {!folder ? <Text style={{color:palette.muted,fontSize:11}}>{tr('Спочатку оберіть папку з резервними копіями.','Choose the backup folder first.','Сначала выберите папку с резервными копиями.')}</Text> :
      files.length === 0 ? <Text style={{color:palette.muted,fontSize:11}}>{tr('У папці поки немає резервних копій.','No backup files in this folder yet.','В папке пока нет резервных копий.')}</Text> :
      files.map((file) => <Pressable key={file.uri} disabled={busy} onPress={() => void restore(file)} style={{borderWidth:1,borderColor:palette.border,borderRadius:9,padding:10,marginBottom:6,backgroundColor:palette.input,opacity:busy?0.5:1}}>
        <Text style={{color:palette.text,fontSize:11,fontWeight:'800'}}>{file.name.replace('MotoInstructor-daily-','').replace('MotoInstructor-monthly-','Monthly · ').replace('MotoInstructor-export-','Export · ')}</Text>
        <Text style={{color:palette.muted,fontSize:10,marginTop:3}}>{file.name.startsWith('MotoInstructor-monthly-')?tr('Щомісячна копія · безстрокове зберігання','Monthly archive · retained indefinitely','Ежемесячная копия · хранится бессрочно'):tr('Щоденна копія','Daily archive','Ежедневная копия')}</Text>
      </Pressable>)
    }
    {busy ? <View style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:8}}><ActivityIndicator size="small" color="#176B55"/><Text style={{color:palette.muted,fontSize:11}}>{tr('Виконується…','Working…','Выполняется…')}</Text></View> : null}
    <Text style={{color:palette.muted,fontSize:10,lineHeight:15,marginTop:8}}>{tr('Зберігаються 7 останніх щоденних копій та одна копія кожного місяця без автоматичного видалення. Відновлення замінює локальні дані після підтвердження.','Keeps the latest 7 daily archives and one archive per month indefinitely. Restore replaces local data after confirmation.','Хранятся 7 последних ежедневных копий и одна копия каждого месяца без автоматического удаления. Восстановление заменяет локальные данные после подтверждения.')}</Text>
  </View>;
}
