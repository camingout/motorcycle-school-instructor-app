"use client";

import { useEffect, useRef, useState } from "react";
import "./booking-requests-panel.css";

type Match = { id: string; fullName: string; phone: string | null; email: string | null };
type BookingRequest = {
  id: string; studentName: string; studentPhone: string; studentEmail: string | null;
  itemType: "lesson" | "course"; itemName: string | null; startsAt: string;
  durationMinutes: number; instructorName: string; schoolName: string | null;
  studentMatch: "existing" | "new" | "ambiguous"; studentMatches: Match[];
};

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    weekday: "short", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}

export function BookingRequestsPanel() {
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [newRequestCount, setNewRequestCount] = useState(0);
  const knownRequestIds = useRef<Set<string> | null>(null);
  const loadingRef = useRef(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try { const enabled = window.localStorage.getItem("booking-request-sound") === "on"; soundEnabledRef.current = enabled; setSoundEnabled(enabled); }
    catch { setSoundEnabled(false); }
  }, []);

  function playNewRequestSound() {
    const audioContext = audioContextRef.current;
    if (!soundEnabledRef.current || !audioContext || audioContext.state !== "running") return;
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    oscillator.frequency.setValueAtTime(1174.66, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.25);
  }

  async function toggleSound() {
    if (soundEnabled) {
      try {
        const AudioContextConstructor = window.AudioContext;
        if (!AudioContextConstructor) throw new Error("Audio is unavailable");
        const audioContext = audioContextRef.current ?? new AudioContextConstructor();
        audioContextRef.current = audioContext;
        if (audioContext.state !== "running") await audioContext.resume();
        if (audioContext.state === "running") return;
      } catch {}
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      try { window.localStorage.setItem("booking-request-sound", "off"); } catch {}
      return;
    }
    try {
      const AudioContextConstructor = window.AudioContext;
      if (!AudioContextConstructor) throw new Error("Audio is unavailable");
      const audioContext = audioContextRef.current ?? new AudioContextConstructor();
      audioContextRef.current = audioContext;
      await audioContext.resume();
      soundEnabledRef.current = true;
      setSoundEnabled(true);
      window.localStorage.setItem("booking-request-sound", "on");
      // Play a short confirmation tone as part of the user's enabling gesture.
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(660, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.17);
    } catch {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      setError("Браузер не дозволив увімкнути звук. Перевірте налаштування звуку браузера.");
    }
  }

  async function load(options: { silent?: boolean } = {}) {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (!options.silent) setLoading(true);
    try {
      const response = await fetch("/api/private/booking-requests", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити заявки.");
      const nextRequests: BookingRequest[] = data.requests ?? [];
      const nextIds = new Set(nextRequests.map(item => item.id));

      if (knownRequestIds.current === null) {
        // The first response establishes a baseline; existing requests are not marked as new.
        knownRequestIds.current = nextIds;
      } else {
        const added = Array.from(nextIds).filter(id => !knownRequestIds.current?.has(id));
        if (added.length > 0) {
          setNewRequestCount(current => current + added.length);
          playNewRequestSound();
        }
        knownRequestIds.current = nextIds;
      }

      setRequests(nextRequests);
      setSelected(current => {
        const next = Object.fromEntries(
          Object.entries(current).filter(([id]) => nextIds.has(id)),
        );
        for (const item of nextRequests) {
          if (item.studentMatch === "ambiguous" && next[item.id] === undefined) next[item.id] = "";
        }
        return next;
      });
      if (!options.silent) setError("");
    } catch (e) {
      if (!options.silent) {
        setError(e instanceof Error ? e.message : "Помилка завантаження заявок.");
      }
    } finally {
      loadingRef.current = false;
      if (!options.silent) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => { void load({ silent: true }); }, 15_000);
    return () => window.clearInterval(interval);
  }, []);

  async function decide(item: BookingRequest, action: "confirm" | "reject") {
    if (action === "confirm" && item.studentMatch === "ambiguous" && !selected[item.id]) {
      setError("Для цієї заявки оберіть картку учня або створення нової картки.");
      return;
    }
    setBusyId(item.id); setError("");
    try {
      const response = await fetch("/api/private/booking-requests", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: item.id, action,
          ...(selected[item.id] && selected[item.id] !== "__new__" ? { studentId: selected[item.id] } : {}),
          ...(selected[item.id] === "__new__" ? { createNewStudent: true } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не вдалося опрацювати заявку.");
      setRequests(current => current.filter(row => row.id !== item.id));
      setSelected(current => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
      knownRequestIds.current?.delete(item.id);
      if (requests.length <= 1) setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Помилка опрацювання заявки.");
    } finally { setBusyId(""); }
  }

  function togglePanel() {
    if (!open) {
      setNewRequestCount(0);
      setOpen(true);
      void load();
    } else {
      setOpen(false);
    }
  }

  return <>
    <div className="booking-requests-controls">
      <button type="button" className="button secondary booking-requests-trigger"
        aria-expanded={open} aria-label={`Заявки на запис: ${requests.length}`}
        onClick={togglePanel}>
        <span>Заявки</span>
        <span className="booking-requests-count" aria-live="polite">{requests.length}</span>
        {newRequestCount > 0 ? <span className="booking-requests-new" aria-live="polite">Нові: {newRequestCount}</span> : null}
      </button>
      <button type="button" className="button secondary booking-requests-sound-toggle"
        aria-label={soundEnabled ? "Вимкнути звук заявок" : "Увімкнути звук заявок"}
        aria-pressed={soundEnabled}
        title={soundEnabled ? "Звук заявок увімкнено" : "Увімкнути звук заявок"}
        onClick={() => void toggleSound()}>
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none"
          stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 5 6 9H3v6h3l5 4V5Z" />
          {soundEnabled
            ? <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></>
            : <><path d="m16 9 5 6" /><path d="m21 9-5 6" /></>}
        </svg>
      </button>
    </div>
    {open ? <>
      <button type="button" className="booking-requests-backdrop" aria-label="Закрити заявки" onClick={() => setOpen(false)} />
      <aside className="booking-requests-drawer" aria-label="Заявки на запис">
        <header className="booking-requests-header">
          <div><h2>Заявки на запис</h2><p>{requests.length} очікують підтвердження</p></div>
          <button type="button" className="booking-requests-close" onClick={() => setOpen(false)} aria-label="Закрити панель заявок">Заявки · Закрити ×</button>
        </header>
        {error ? <p className="booking-requests-error" role="alert">{error}</p> : null}
        {loading ? <p className="booking-requests-empty">Завантажуємо заявки…</p> :
          requests.length === 0 ? <p className="booking-requests-empty">Нових заявок немає.</p> :
          <div className="booking-requests-list">
            {requests.map(item => <article key={item.id} className="booking-request-card">
              <div className="booking-request-card-top">
                <strong>{item.studentName}</strong>
                <span className={`booking-student-match ${item.studentMatch}`}>
                  {item.studentMatch === "existing" ? "Діючий учень" : item.studentMatch === "ambiguous" ? "Потрібно уточнити" : "Новий учень"}
                </span>
              </div>
              <a href={`tel:${item.studentPhone}`}>{item.studentPhone}</a>
              {item.studentEmail ? <span>{item.studentEmail}</span> : null}
              <div className="booking-request-detail">
                <span className={`booking-request-kind ${item.itemType}`}>{item.itemType === "course" ? "Навчальний курс" : "Разове заняття · часто пробне"}</span>
                <strong>{item.itemName ?? (item.itemType === "course" ? "Навчальний курс" : "Заняття")}</strong>
                <span>{dateLabel(item.startsAt)} · {item.durationMinutes} хв</span>
                <span>{item.instructorName}{item.schoolName ? ` · ${item.schoolName}` : ""}</span>
              </div>
              {item.studentMatch === "existing" && item.studentMatches[0] ?
                <p className="booking-student-note">Картка: {item.studentMatches[0].fullName}</p> : null}
              {item.studentMatch === "ambiguous" ? <label className="booking-student-select">
                Знайдено кілька карток з цим номером
                <select value={selected[item.id] ?? ""} onChange={event => setSelected(current => ({ ...current, [item.id]: event.target.value }))}>
                  <option value="">Оберіть учня…</option>
                  <option value="__new__">Це новий учень — створити картку</option>
                  {item.studentMatches.map(student => <option key={student.id} value={student.id}>{student.fullName}{student.phone ? ` — ${student.phone}` : ""}</option>)}
                </select>
              </label> : null}
              <div className="booking-request-actions">
                <button type="button" className="button" disabled={busyId === item.id}
                  onClick={() => void decide(item, "confirm")}>{busyId === item.id ? "Обробка…" : "Підтвердити"}</button>
                <button type="button" className="button secondary" disabled={busyId === item.id}
                  onClick={() => void decide(item, "reject")}>Відхилити</button>
              </div>
            </article>)}
          </div>}
      </aside>
    </> : null}
  </>;
}
