"use client";

import { useCallback, useEffect, useState } from "react";

type Exception = {
  id: string; overrideDate: string; isWorkingDay: boolean; note: string | null;
  intervals: { intervalType: "work" | "break"; startsAt: string; endsAt: string }[];
};

export function OrganizationScheduleExceptionsEditor({ schoolId, schoolName }: { schoolId?: string; schoolName?: string }) {
  const [items, setItems] = useState<Exception[]>([]);
  const [date, setDate] = useState("");
  const [working, setWorking] = useState(false);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("18:00");
  const [breakEnabled, setBreakEnabled] = useState(false);
  const [breakStart, setBreakStart] = useState("13:00");
  const [breakEnd, setBreakEnd] = useState("14:00");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = schoolId ? `/api/organizations/schedule/overrides?schoolId=${encodeURIComponent(schoolId)}` : "/api/organizations/schedule/overrides";
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json() as { overrides?: Exception[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити винятки.");
      setItems(data.overrides ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Помилка завантаження.");
    } finally {
      setLoading(false);
    }
  }, [schoolId]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!date || saving) { setError("Оберіть дату."); return; }
    setSaving(true); setError(""); setMessage("");
    const intervals = working ? [
      { intervalType: "work", startsAt: start, endsAt: end },
      ...(breakEnabled ? [{ intervalType: "break", startsAt: breakStart, endsAt: breakEnd }] : []),
    ] : [];
    try {
      const response = await fetch("/api/organizations/schedule/overrides", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId: schoolId ?? null, overrideDate: date, isWorkingDay: working, note, intervals }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Не вдалося зберегти виняток.");
      setMessage(schoolId ? "Особливий день філії збережено." : "Виняток вітрини збережено.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Помилка збереження.");
    } finally { setSaving(false); }
  }

  async function remove(value: string) {
    setError(""); setMessage("");
    try {
      const params = new URLSearchParams({ date: value });
      if (schoolId) params.set("schoolId", schoolId);
      const response = await fetch("/api/organizations/schedule/overrides?" + params.toString(), { method: "DELETE" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Не вдалося видалити виняток.");
      setMessage("Виняток видалено. Для цієї дати знову діє щотижневий графік.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Помилка видалення.");
    }
  }

  return <div className="schedule-page exceptions-page">
    <section className="schedule-card exceptions-editor-card">
      <div className="schedule-card-title">
        <div>
          <h2>{schoolId ? `Особливі дні: ${schoolName ?? "філія"}` : "Особливі дні вітрини мотошколи"}</h2>
          <p>{schoolId ? "Винятки застосовуються лише до вибраної філії та не змінюють графіки інших філій." : "Інформаційні винятки організаційної вітрини; вони не змінюють операційні графіки філій."}</p>
        </div>
      </div>
      <div className="exceptions-form-grid">
        <label className="exception-field">
          <span>Дата</span>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        </label>
        <label className="exception-working-toggle">
          <input type="checkbox" checked={working} onChange={e => setWorking(e.target.checked)} />
          <span>Працюємо цього дня</span>
        </label>
        {working ? <>
          <div className="exception-period">
            <span className="exception-field-label">Робочий час</span>
            <div className="time-range">
              <input aria-label="Початок робочого дня" type="time" value={start} onChange={e => setStart(e.target.value)} />
              <span>—</span>
              <input aria-label="Завершення робочого дня" type="time" value={end} onChange={e => setEnd(e.target.value)} />
            </div>
          </div>
          <div className="exception-period">
            <label className="exception-working-toggle">
              <input type="checkbox" checked={breakEnabled} onChange={e => setBreakEnabled(e.target.checked)} />
              <span>Перерва</span>
            </label>
            {breakEnabled ? <div className="time-range">
              <input aria-label="Початок перерви" type="time" value={breakStart} onChange={e => setBreakStart(e.target.value)} />
              <span>—</span>
              <input aria-label="Кінець перерви" type="time" value={breakEnd} onChange={e => setBreakEnd(e.target.value)} />
            </div> : null}
          </div>
        </> : null}
        <label className="exception-field exception-note-field">
          <span>Примітка</span>
          <input value={note} maxLength={240} onChange={e => setNote(e.target.value)} placeholder="Наприклад, державне свято" />
        </label>
      </div>
      <div className="schedule-save-row exceptions-save-row">
        <button className="button" type="button" disabled={saving || !date} onClick={save}>
          {saving ? "Зберігаємо…" : "Додати / оновити виняток"}
        </button>
      </div>
      {error ? <p role="alert" className="google-calendar-error">{error}</p> : null}
      {message ? <p role="status" className="saved-note">{message}</p> : null}
    </section>

    <section className="schedule-card exceptions-list-card">
      <div className="schedule-card-title">
        <div>
          <h2>Додані винятки</h2>
          <p>Для видаленої дати автоматично знову застосовується звичайний тижневий графік.</p>
        </div>
        <span className="exceptions-count">{items.length}</span>
      </div>
      {loading ? <p className="schedule-help">Завантажуємо особливі дні…</p> : items.length ? (
        <div className="exceptions-list">
          {items.map(item => <article className="exception-entry" key={item.id}>
            <div className="exception-entry-main">
              <strong>{new Intl.DateTimeFormat("uk-UA", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(item.overrideDate + "T12:00:00"))}</strong>
              <span className={item.isWorkingDay ? "exception-status is-working" : "exception-status is-off"}>
                {item.isWorkingDay ? "Робочий день" : "Вихідний"}
              </span>
              {item.isWorkingDay ? <span className="exception-hours">
                {item.intervals.filter(x => x.intervalType === "work").map(x => x.startsAt + "–" + x.endsAt).join(", ")}
                {item.intervals.some(x => x.intervalType === "break") ? " · Перерва: " + item.intervals.filter(x => x.intervalType === "break").map(x => x.startsAt + "–" + x.endsAt).join(", ") : ""}
              </span> : null}
              {item.note ? <span className="exception-note">{item.note}</span> : null}
            </div>
            <button className="button secondary exception-remove-button" type="button" onClick={() => void remove(item.overrideDate)}>Видалити</button>
          </article>)}
        </div>
      ) : <p className="schedule-help exceptions-empty">Особливих днів поки немає.</p>}
    </section>
  </div>;
}
