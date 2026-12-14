"use client";

import { useCallback, useEffect, useState } from "react";
import "./lesson-time-change-notifications-panel.css";

type Notification = {
  id: string;
  lessonId: string;
  changedByRole: "owner" | "admin" | "instructor";
  previousStartsAt: string;
  previousEndsAt: string;
  newStartsAt: string;
  newEndsAt: string;
  createdAt: string;
  readAt: string | null;
  studentName: string;
  instructorName: string;
  lessonTypeName: string;
  changedByName: string | null;
  changedByEmail: string;
};

function dateTime(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}

export function LessonTimeChangeNotificationsPanel() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const response = await fetch("/api/private/lesson-time-change-notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(Number(data.unreadCount) || 0);
    } catch {
      // Keep the last successful notification list during transient network failures.
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => { void load(); }, 60_000);
    return () => window.clearInterval(interval);
  }, [load]);

  async function markAllRead() {
    setBusy(true);
    try {
      const response = await fetch("/api/private/lesson-time-change-notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      if (response.ok) await load();
    } finally {
      setBusy(false);
    }
  }

  return <div className="lesson-change-notifications">
    <button type="button" className="button secondary booking-requests-trigger" aria-expanded={open}
      onClick={() => { setOpen(value => !value); if (!open) void load(true); }}>
      <span>Зміни в розкладі</span>
      {unreadCount > 0 ? <span className="booking-requests-count">{unreadCount}</span> : null}
    </button>
    {open ? <>
      <button type="button" className="lesson-change-backdrop" aria-label="Закрити сповіщення" onClick={() => setOpen(false)} />
      <section className="lesson-change-popover" aria-label="Зміни в розкладі">
        <header className="lesson-change-header">
          <div><strong>Зміни в розкладі</strong><span>{unreadCount} непрочитаних</span></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Закрити">×</button>
        </header>
        {unreadCount > 0 ? <button type="button" className="lesson-change-mark-read"
          disabled={busy} onClick={() => void markAllRead()}>{busy ? "Зберігаємо…" : "Позначити всі прочитаними"}</button> : null}
        {loading ? <p className="lesson-change-empty">Завантажуємо…</p> :
          notifications.length === 0 ? <p className="lesson-change-empty">Змін часу поки немає.</p> :
          <div className="lesson-change-list">
            {notifications.map(item => <article key={item.id} className={item.readAt ? "lesson-change-card" : "lesson-change-card unread"}>
              <div className="lesson-change-card-heading"><strong>{item.studentName}</strong>{!item.readAt ? <span>Нове</span> : null}</div>
              <p>{item.lessonTypeName} · {item.instructorName}</p>
              <div className="lesson-change-times">
                <span>{dateTime(item.previousStartsAt)} – {dateTime(item.previousEndsAt)}</span>
                <b>→</b>
                <strong>{dateTime(item.newStartsAt)} – {dateTime(item.newEndsAt)}</strong>
              </div>
              <small>{item.changedByRole === "instructor" ? "Інструктор" : "Адміністратор"}: {item.changedByName || item.changedByEmail} · {dateTime(item.createdAt)}</small>
            </article>)}
          </div>}
      </section>
    </> : null}
  </div>;
}
