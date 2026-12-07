"use client";

import { useEffect, useState } from "react";

type Period = { start: string; end: string };
type Day = { enabled: boolean; periods: Period[]; breaks: Period[] };
type Schedule = Record<string, Day>;

const days = [
  ["monday", "Понеділок"], ["tuesday", "Вівторок"], ["wednesday", "Середа"],
  ["thursday", "Четвер"], ["friday", "П’ятниця"], ["saturday", "Субота"], ["sunday", "Неділя"],
] as const;

const defaults: Schedule = Object.fromEntries(days.map(([key], index) => [
  key,
  { enabled: index < 5, periods: [{ start: "09:00", end: "18:00" }], breaks: index < 5 ? [{ start: "13:00", end: "14:00" }] : [] },
]));

const storageKey = "instructor-pro-weekly-schedule-demo";

export function WeeklyScheduleEditor() {
  const [schedule, setSchedule] = useState<Schedule>(defaults);
  const [duration, setDuration] = useState("60");
  const [buffer, setBuffer] = useState("15");
  const [minimumNotice, setMinimumNotice] = useState("3");
  const [bookingHorizon, setBookingHorizon] = useState("14");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const data = JSON.parse(raw);
        if (data.schedule) setSchedule(data.schedule);
        if (data.duration) setDuration(data.duration);
        if (data.buffer) setBuffer(data.buffer);
        if (data.minimumNotice) setMinimumNotice(data.minimumNotice);
        if (data.bookingHorizon) setBookingHorizon(data.bookingHorizon);
      }
    } catch { /* Ignore invalid demo data and keep defaults. */ }
  }, []);

  function updateDay(dayKey: string, patch: Partial<Day>) {
    setSchedule(current => ({ ...current, [dayKey]: { ...current[dayKey], ...patch } }));
    setSaved(false);
  }

  function updatePeriod(dayKey: string, kind: "periods" | "breaks", index: number, patch: Partial<Period>) {
    const day = schedule[dayKey];
    const next = day[kind].map((period, i) => i === index ? { ...period, ...patch } : period);
    updateDay(dayKey, kind === "periods" ? { periods: next } : { breaks: next });
  }

  function addPeriod(dayKey: string, kind: "periods" | "breaks") {
    const day = schedule[dayKey];
    updateDay(dayKey, { [kind]: [...day[kind], { start: kind === "periods" ? "09:00" : "13:00", end: kind === "periods" ? "18:00" : "14:00" }] });
  }

  function removePeriod(dayKey: string, kind: "periods" | "breaks", index: number) {
    const day = schedule[dayKey];
    updateDay(dayKey, { [kind]: day[kind].filter((_, i) => i !== index) });
  }

  function save() {
    window.localStorage.setItem(storageKey, JSON.stringify({ schedule, duration, buffer, minimumNotice, bookingHorizon }));
    setSaved(true);
  }

  return <div className="schedule-page">
    <a className="back" href="/private-test">← До приватної зони</a>
    <header className="schedule-heading">
      <span className="eyebrow">INSTRUCTOR SETTINGS</span>
      <h1>Графік роботи</h1>
      <p>Постійний тижневий шаблон. Він діє для всіх майбутніх дат, доки ви не зміните налаштування.</p>
    </header>

    <section className="schedule-card">
      <div className="schedule-card-title"><div><h2>Робочі дні та години</h2><p>Для одного дня можна додати кілька робочих проміжків і перерв</p></div></div>
      <div className="day-list">
        {days.map(([key, label]) => {
          const day = schedule[key];
          return <article className={`day-row ${day.enabled ? "" : "day-off"}`} key={key}>
            <div className="day-top">
              <label className="day-toggle"><input type="checkbox" checked={day.enabled} onChange={e => updateDay(key, { enabled: e.target.checked })} /><strong>{label}</strong></label>
              {!day.enabled && <span className="day-off-label">Вихідний</span>}
            </div>
            {day.enabled && <div className="day-content">
              <div className="period-group">
                <span className="period-caption">Робочий час</span>
                {day.periods.map((period, index) => <div className="time-range" key={`work-${index}`}>
                  <input aria-label={`${label}: початок роботи ${index + 1}`} type="time" value={period.start} onChange={e => updatePeriod(key, "periods", index, { start: e.target.value })} />
                  <span>—</span>
                  <input aria-label={`${label}: кінець роботи ${index + 1}`} type="time" value={period.end} onChange={e => updatePeriod(key, "periods", index, { end: e.target.value })} />
                  <button className="remove-time" type="button" aria-label="Видалити проміжок" onClick={() => removePeriod(key, "periods", index)}>×</button>
                </div>)}
                <button type="button" className="add-time" onClick={() => addPeriod(key, "periods")}>＋ Додати робочий проміжок</button>
              </div>
              <div className="period-group break-group">
                <span className="period-caption">Перерви</span>
                {day.breaks.map((period, index) => <div className="time-range" key={`break-${index}`}>
                  <input aria-label={`${label}: початок перерви ${index + 1}`} type="time" value={period.start} onChange={e => updatePeriod(key, "breaks", index, { start: e.target.value })} />
                  <span>—</span>
                  <input aria-label={`${label}: кінець перерви ${index + 1}`} type="time" value={period.end} onChange={e => updatePeriod(key, "breaks", index, { end: e.target.value })} />
                  <button className="remove-time" type="button" aria-label="Видалити перерву" onClick={() => removePeriod(key, "breaks", index)}>×</button>
                </div>)}
                <button type="button" className="add-time" onClick={() => addPeriod(key, "breaks")}>＋ Додати перерву</button>
              </div>
            </div>}
          </article>;
        })}
      </div>
    </section>

    <section className="schedule-card">
      <h2>Правила онлайн-запису</h2>
      <p className="schedule-help">Ці параметри впливають на те, які вільні години побачить учень</p>
      <div className="rules-grid">
        <label>Тривалість заняття<select value={duration} onChange={e => { setDuration(e.target.value); setSaved(false); }}><option value="60">60 хвилин</option><option value="90">90 хвилин</option><option value="120">120 хвилин</option></select></label>
        <label>Інтервал між заняттями<select value={buffer} onChange={e => { setBuffer(e.target.value); setSaved(false); }}><option value="0">Без інтервалу</option><option value="15">15 хвилин</option><option value="30">30 хвилин</option></select></label>
        <label>Мінімум часу до запису<select value={minimumNotice} onChange={e => { setMinimumNotice(e.target.value); setSaved(false); }}><option value="0">Без обмеження</option><option value="1">1 година</option><option value="3">3 години</option><option value="6">6 годин</option><option value="12">12 годин</option><option value="24">24 години</option></select></label>
        <label>Запис наперед<select value={bookingHorizon} onChange={e => { setBookingHorizon(e.target.value); setSaved(false); }}><option value="7">7 днів</option><option value="14">14 днів</option><option value="21">21 день</option><option value="30">30 днів</option></select></label>
      </div>
    </section>

    <div className="schedule-save-row">
      <button type="button" className="button" onClick={save}>Зберегти графік</button>
      {saved && <span className="saved-note">✓ Збережено на цьому пристрої</span>}
    </div>
    <p className="schedule-demo-note">Демонстраційний режим: налаштування поки зберігаються лише в браузері цього пристрою. Вони ще не передаються в онлайн-сервіс і не змінюють реальну доступність запису.</p>
  </div>;
}
