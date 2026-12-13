"use client";

import { useEffect, useState } from "react";

const days = [
  ["Понеділок", 1], ["Вівторок", 2], ["Середа", 3], ["Четвер", 4],
  ["П’ятниця", 5], ["Субота", 6], ["Неділя", 0],
] as const;
type Day = { enabled: boolean; start: string; end: string; breakEnabled: boolean; breakStart: string; breakEnd: string };
type StoredInterval = { dayOfWeek: number; intervalType: "work" | "break"; startsAt: string; endsAt: string };
const defaults: Day[] = days.map((_, index) => ({
  enabled: index < 5, start: "09:00", end: "18:00",
  breakEnabled: index < 5, breakStart: "13:00", breakEnd: "14:00",
}));

export function OrganizationWeeklyScheduleEditor({ schoolId, schoolName }: { schoolId?: string; schoolName?: string }) {
  const [values, setValues] = useState<Day[]>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [slotStepMinutes, setSlotStepMinutes] = useState("15");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const endpoint = schoolId ? `/api/organizations/schedule?schoolId=${encodeURIComponent(schoolId)}` : "/api/organizations/schedule";
        const response = await fetch(endpoint, { cache: "no-store" });
        const data = await response.json() as { intervals?: StoredInterval[]; schedule?: { slotStepMinutes?: number } | null; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити графік мотошколи.");
        if (cancelled) return;
        if (data.schedule?.slotStepMinutes !== undefined) setSlotStepMinutes(String(data.schedule.slotStepMinutes));
        if (!data.schedule) return;
        const next = days.map(() => ({ enabled: false, start: "09:00", end: "18:00", breakEnabled: false, breakStart: "13:00", breakEnd: "14:00" }));
        for (const item of data.intervals ?? []) {
          const index = days.findIndex(([, day]) => day === item.dayOfWeek);
          if (index < 0) continue;
          if (item.intervalType === "work") {
            next[index].enabled = true;
            next[index].start = item.startsAt.slice(0, 5);
            next[index].end = item.endsAt.slice(0, 5);
          } else {
            next[index].breakEnabled = true;
            next[index].breakStart = item.startsAt.slice(0, 5);
            next[index].breakEnd = item.endsAt.slice(0, 5);
          }
        }
        if (!cancelled) setValues(next);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Не вдалося завантажити графік мотошколи.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [schoolId]);

  function update(index: number, patch: Partial<Day>) {
    setValues(current => current.map((day, i) => i === index ? { ...day, ...patch } : day));
    setMessage("");
  }

  async function save() {
    if (saving) return;
    setSaving(true); setError(""); setMessage("");
    const intervals: StoredInterval[] = [];
    values.forEach((day, index) => {
      if (!day.enabled) return;
      intervals.push({ dayOfWeek: days[index][1], intervalType: "work", startsAt: day.start, endsAt: day.end });
      if (day.breakEnabled) intervals.push({ dayOfWeek: days[index][1], intervalType: "break", startsAt: day.breakStart, endsAt: day.breakEnd });
    });
    try {
      const response = await fetch("/api/organizations/schedule", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId: schoolId ?? null, name: schoolId ? `Графік — ${schoolName ?? "філія"}` : "Графік мотошколи", timezone: "Europe/Kyiv", slotStepMinutes: Number(slotStepMinutes), intervals }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Не вдалося зберегти графік мотошколи.");
      setMessage(schoolId ? `Графік філії «${schoolName ?? ""}» збережено.` : "Графік-вітрину мотошколи збережено.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося зберегти графік мотошколи.");
    } finally { setSaving(false); }
  }

  return <div className="schedule-page organization-weekly-schedule-page">
    <section className="schedule-card organization-weekly-days-card">
      <div className="schedule-card-title">
        <div>
          <h2>{schoolId ? `Графік роботи: ${schoolName ?? "філія"}` : "Графік мотошколи — вітрина"}</h2>
          <p>{schoolId ? "Незалежні робочі години цієї філії. Налаштування інших філій не змінюються." : "Загальний інформаційний графік організації. Він не визначає операційну доступність філій."}</p>
        </div>
      </div>
      {loading ? <p className="schedule-help">Завантажуємо графік…</p> : (
        <div className="day-list organization-weekly-days-grid">
          {values.map((day, index) => (
            <article className={`day-row organization-weekly-day-row ${day.enabled ? "" : "day-off"}`} key={days[index][1]}>
              <div className="day-top">
                <label className="day-toggle">
                  <input type="checkbox" checked={day.enabled} onChange={e => update(index, { enabled: e.target.checked })} />
                  <strong>{days[index][0]}</strong>
                </label>
                {!day.enabled ? <span className="day-off-label">Вихідний</span> : null}
              </div>
              {day.enabled ? (
                <div className="day-content">
                  <div className="period-group">
                    <span className="period-caption">Робочий час</span>
                    <div className="time-range">
                      <input aria-label={`Відкриття: ${days[index][0]}`} type="time" value={day.start} onChange={e => update(index, { start: e.target.value })} />
                      <span>—</span>
                      <input aria-label={`Закриття: ${days[index][0]}`} type="time" value={day.end} onChange={e => update(index, { end: e.target.value })} />
                    </div>
                  </div>
                  <div className="period-group break-group">
                    <label className="day-toggle">
                      <input type="checkbox" checked={day.breakEnabled} onChange={e => update(index, { breakEnabled: e.target.checked })} />
                      <strong>Перерва</strong>
                    </label>
                    {day.breakEnabled ? (
                      <div className="time-range">
                        <input aria-label={`Початок перерви: ${days[index][0]}`} type="time" value={day.breakStart} onChange={e => update(index, { breakStart: e.target.value })} />
                        <span>—</span>
                        <input aria-label={`Кінець перерви: ${days[index][0]}`} type="time" value={day.breakEnd} onChange={e => update(index, { breakEnd: e.target.value })} />
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
      {error ? <p className="google-calendar-error" role="alert">{error}</p> : null}
    </section>

    <section className="schedule-card organization-weekly-rules-card">
      <div className="schedule-card-title">
        <div>
          <h2>Крок початку заняття</h2>
          <p>{schoolId ? "Визначає крок початку занять у вибраній філії." : "Інформаційний крок початку занять для вітрини організації."}</p>
        </div>
      </div>
      <div className="rules-grid">
        <label>
          Крок початку заняття
          <select value={slotStepMinutes} onChange={e => { setSlotStepMinutes(e.target.value); setMessage(""); }}>
            <option value="0">Без обмежень</option>
            <option value="15">15 хвилин</option>
            <option value="30">30 хвилин</option>
            <option value="60">60 хвилин</option>
          </select>
        </label>
      </div>
    </section>

    <div className="schedule-save-row organization-weekly-save-row">
      <button className="button" type="button" onClick={save} disabled={loading || saving}>
        {saving ? "Зберігаємо…" : schoolId ? "Зберегти графік філії" : "Зберегти графік-вітрину"}
      </button>
      {message ? <span className="saved-note" role="status">{message}</span> : null}
    </div>
  </div>;
}
