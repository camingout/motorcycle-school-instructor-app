"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "../../preferences-provider";

type BackupEvent = { id: string; action: string; details: Record<string, unknown>; createdAt: string; actorEmail: string | null };

export function OrganizationBackups({ organizationName }: { organizationName: string }) {
  const { t } = usePreferences();
  const [events, setEvents] = useState<BackupEvent[]>([]);
  const [password, setPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadEvents() {
    const response = await fetch("/api/private/backups", { cache: "no-store" });
    const data = await response.json();
    if (response.ok) setEvents(data.events ?? []);
  }
  useEffect(() => { void loadEvents(); }, []);

  async function submit(mode: "create" | "restore") {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const form = new FormData();
      form.set("mode", mode);
      form.set("password", password);
      if (mode === "restore" && file) {
        form.set("file", file);
        form.set("confirmOrganizationName", confirmation);
      }
      const response = await fetch("/api/private/backups", { method: "POST", body: form });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? t("Не вдалося виконати операцію."));
      }
      if (mode === "create") {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `instructor-pro-backup-${new Date().toISOString().slice(0, 10)}.ipbackup`;
        document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage(t("Резервну копію зашифровано та завантажено на ваш комп’ютер."));
      } else {
        const data = await response.json();
        setMessage(t("Відновлення завершено. Кількість записів: ") + Object.values(data.counts as Record<string, number>).reduce((sum, count) => sum + count, 0));
        setFile(null); setConfirmation("");
      }
      setPassword("");
      await loadEvents();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Сталася помилка."));
    } finally { setBusy(false); }
  }

  return <div className="schedule-page backup-page">
    <a className="back" href="/private-test">← {t("До кабінету")}</a>
    <header className="schedule-heading">
      <span className="eyebrow">INSTRUCTOR PRO</span>
      <h1>{t("Резервні копії")}</h1>
      <p>{t("Організація:")} <strong>{organizationName}</strong>. {t("Файл містить лише дані цієї організації та захищений паролем.")}</p>
    </header>
    <section className="schedule-card backup-workspace-card" style={{ display: "grid", gap: 16 }}>
      <div className="backup-create-pane">
        <h2>{t("Створити резервну копію")}</h2>
        <p>{t("Зашифрований файл буде завантажено безпосередньо на цей комп’ютер. Сервер не зберігає копію.")}</p>
        <label>{t("Пароль для шифрування")}<input type="password" autoComplete="new-password" minLength={10} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
        <button className="button" type="button" disabled={busy || password.length < 10} onClick={() => void submit("create")}>{busy ? t("Обробляємо…") : t("Створити й завантажити копію")}</button>
      </div>
      <div className="backup-restore-pane">
        <h2>{t("Відновити з резервної копії")}</h2>
        <p>{t("Відновлення додасть або оновить записи з файлу. Воно не видаляє поточні записи, яких немає у копії.")}</p>
        <label>{t("Файл резервної копії")}<input type="file" accept=".ipbackup,application/octet-stream" onChange={e => setFile(e.target.files?.[0] ?? null)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
        <label>{t("Пароль резервної копії")}<input type="password" autoComplete="new-password" minLength={10} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
        <label>{t("Для підтвердження введіть назву організації:")} <strong>{organizationName}</strong><input value={confirmation} onChange={e => setConfirmation(e.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
        <button className="button secondary" type="button" disabled={busy || !file || password.length < 10 || confirmation !== organizationName} onClick={() => void submit("restore")}>{busy ? t("Відновлюємо…") : t("Підтвердити відновлення")}</button>
      </div>
      {message && <p className="google-calendar-message" role="status">{message}</p>}
      {error && <p className="google-calendar-error" role="alert">{error}</p>}
    </section>
    <section className="schedule-card backup-history-card">
      <h2>{t("Журнал дій")}</h2>
      <p>{t("Останні операції резервного копіювання та відновлення цієї організації.")}</p>
      {events.length === 0 ? <p className="google-calendar-muted">{t("Операцій ще немає.")}</p> : <div style={{ display: "grid", gap: 10 }}>
        {events.map(event => <article key={event.id} style={{ borderBottom: "1px solid var(--border, #dfe3eb)", paddingBottom: 10 }}>
          <strong>{event.action === "organization_backup_created" ? t("Створено резервну копію") : event.action === "organization_backup_restored" ? t("Відновлено резервну копію") : event.action === "organization_backup_create_failed" ? t("Помилка створення копії") : t("Помилка відновлення")}</strong>
          <div style={{ color: "var(--muted, #667085)", fontSize: 13 }}>{new Date(event.createdAt).toLocaleString()} · {event.actorEmail ?? t("Невідомий користувач")}</div>
          <div style={{ color: "var(--muted, #667085)", fontSize: 13 }}>{JSON.stringify(event.details)}</div>
        </article>)}
      </div>}
    </section>
  </div>;
}
