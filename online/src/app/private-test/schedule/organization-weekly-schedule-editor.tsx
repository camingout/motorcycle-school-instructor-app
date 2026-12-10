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

export function OrganizationWeeklyScheduleEditor() {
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
        const response = await fetch("/api/organizations/schedule", { cache: "no-store" });
        const data = await response.json() as { intervals?: StoredInterval[]; schedule?: { slotStepMinutes?: number } | null; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити графік мотошколи.");
        if (cancelled) return;
        if (data.schedule?.slotStepMinutes !== undefined) setSlotStepMinutes(String(data.schedule.slotStepMinutes));
        if (!data.intervals?.length) return;
        const next = days.map(() => ({ enabled: false, start: "09:00", end: "18:00", breakEnabled: false, breakStart: "13:00", breakEnd: "14:00" }));
        for (const item of data.intervals) {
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
  }, []);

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
        body: JSON.stringify({ name: "Графік мотошколи", timezone: "Europe/Kyiv", slotStepMinutes: Number(slotStepMinutes), intervals }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Не вдалося зберегти графік мотошколи.");
      setMessage("Графік мотошколи збережено.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося зберегти графік мотошколи.");
    } finally { setSaving(false); }
  }

  return <section className="schedule-card" style={{ marginBottom: 20 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
      <div><h2 style={{ margin: 0 }}>Графік роботи мотошколи</h2><p className="schedule-help">Загальні години роботи школи. Вони застосовуються до всіх інструкторів.</p></div>
      <button className="button" type="button" onClick={save} disabled={loading || saving}>{saving ? "Зберігаємо…" : "Зберегти графік школи"}</button>
    </div>
    {loading ? <p>Завантажуємо графік…</p> : <>
      <label style={{ display: "grid", gap: 6, maxWidth: 320, marginTop: 16 }}><strong>Крок початку заняття</strong><select value={slotStepMinutes} onChange={e => { setSlotStepMinutes(e.target.value); setMessage(""); }}><option value="0">Без обмежень</option><option value="15">15 хвилин</option><option value="30">30 хвилин</option><option value="60">60 хвилин</option></select><small className="schedule-help">Визначає допустимі хвилини початку занять у мотошколі.</small></label>
      <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
      {values.map((day, index) => <div key={days[index][1]} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, alignItems: "center" }}>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={day.enabled} onChange={e => update(index, { enabled: e.target.checked })} />
          <strong>{days[index][0]}</strong>
        </label>
        <label style={{ display: "grid", gap: 3 }}><small>Відкриття</small><input type="time" value={day.start} disabled={!day.enabled} onChange={e => update(index, { start: e.target.value })} /></label>
        <label style={{ display: "grid", gap: 3 }}><small>Закриття</small><input type="time" value={day.end} disabled={!day.enabled} onChange={e => update(index, { end: e.target.value })} /></label>
        <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={day.breakEnabled} disabled={!day.enabled} onChange={e => update(index, { breakEnabled: e.target.checked })} />Перерва</label>
        <div style={{ display: "flex", gap: 6 }}>
          <input aria-label={`Початок перерви: ${days[index][0]}`} type="time" value={day.breakStart} disabled={!day.enabled || !day.breakEnabled} onChange={e => update(index, { breakStart: e.target.value })} />
          <input aria-label={`Кінець перерви: ${days[index][0]}`} type="time" value={day.breakEnd} disabled={!day.enabled || !day.breakEnabled} onChange={e => update(index, { breakEnd: e.target.value })} />
        </div>
      </div>)}
      </div>
    </>}
    {error ? <p role="alert" style={{ color: "var(--danger, #b42318)" }}>{error}</p> : null}
    {message ? <p role="status">{message}</p> : null}
  </section>;
}
