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
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const response = await fetch("/api/private/lesson-time-change-notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setNotifications(data.notifications ?? []);
    } catch {
      // Keep the last successful notification list during transient network failures.
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // Follow the calendar's refresh cycle so notifications and visible lesson slots stay in sync.
    const handleScheduleRefresh = () => { void load(); };
    window.addEventListener("schedule-live-refresh", handleScheduleRefresh);
    return () => window.removeEventListener("schedule-live-refresh", handleScheduleRefresh);
  }, [load]);

  async function acknowledge(id: string) {
    setBusyId(id);
    try {
      const response = await fetch("/api/private/lesson-time-change-notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledgeId: id }),
      });
      if (response.ok) setNotifications(current => current.filter(item => item.id !== id));
    } finally {
      setBusyId(null);
    }
  }

  return <div className="lesson-change-notifications">
    <button type="button" className="button secondary booking-requests-trigger" aria-expanded={open}
      onClick={() => { setOpen(value => !value); if (!open) void load(true); }}>
      <span>Зміни в розкладі</span>
      {notifications.length > 0 ? <span className="booking-requests-count">{notifications.length}</span> : null}
    </button>
    {open ? <>
      <button type="button" className="lesson-change-backdrop" aria-label="Закрити сповіщення" onClick={() => setOpen(false)} />
      <section className="lesson-change-popover" aria-label="Зміни в розкладі">
        <header className="lesson-change-header">
          <div><strong>Зміни в розкладі</strong><span>{notifications.length} очікують підтвердження</span></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Закрити">×</button>
        </header>
        {loading ? <p className="lesson-change-empty">Завантажуємо…</p> :
          notifications.length === 0 ? <p className="lesson-change-empty">Непідтверджених змін немає.</p> :
          <div className="lesson-change-list">
            {notifications.map(item => <article key={item.id} className="lesson-change-card unread">
              <div className="lesson-change-card-heading"><strong>{item.studentName}</strong><span>Нова зміна</span></div>
              <p>{item.lessonTypeName} · {item.instructorName}</p>
              <div className="lesson-change-times">
                <span>{dateTime(item.previousStartsAt)} – {dateTime(item.previousEndsAt)}</span>
                <b>→</b>
                <strong>{dateTime(item.newStartsAt)} – {dateTime(item.newEndsAt)}</strong>
              </div>
              <small>{item.changedByRole === "instructor" ? "Інструктор" : "Адміністратор"}: {item.changedByName || item.changedByEmail} · {dateTime(item.createdAt)}</small>
              <button type="button" className="lesson-change-mark-read" disabled={busyId !== null}
                onClick={() => void acknowledge(item.id)}>
                {busyId === item.id ? "Зберігаємо…" : "Підтверджено"}
              </button>
            </article>)}
          </div>}
      </section>
    </> : null}
  </div>;
}
