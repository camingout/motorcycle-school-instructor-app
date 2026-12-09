"use client";


import { usePreferences } from "../../preferences-provider";
import { useEffect, useState } from "react";
import { LessonsCalendarPanel } from "./lessons-calendar-panel";

type Period = { start: string; end: string };
type Day = { enabled: boolean; periods: Period[]; breaks: Period[] };
type Schedule = Record<string, Day>;
type DateOverrides = Record<string, boolean>;
type GoogleCalendar = { id: string; summary: string; primary: boolean };

const days = [
  ["monday", "Понеділок"], ["tuesday", "Вівторок"], ["wednesday", "Середа"],
  ["thursday", "Четвер"], ["friday", "П’ятниця"], ["saturday", "Субота"], ["sunday", "Неділя"],
] as const;
const weekdayKeys = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];

const defaults: Schedule = Object.fromEntries(days.map(([key], index) => [
  key,
  { enabled: index < 5, periods: [{ start: "09:00", end: "18:00" }], breaks: index < 5 ? [{ start: "13:00", end: "14:00" }] : [] },
]));

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function WeeklyScheduleEditor({ organizationId }: { organizationId: string }) {
  const { t, language } = usePreferences();
  const storageKey = `instructor-pro-weekly-schedule-demo:${organizationId}`;
  const exceptionsStorageKey = `instructor-pro-schedule-date-overrides-demo:${organizationId}`;
  const [schedule, setSchedule] = useState<Schedule>(defaults);
  const [dateOverrides, setDateOverrides] = useState<DateOverrides>({});
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [duration, setDuration] = useState("60");
  const [buffer, setBuffer] = useState("15");
  const [minimumNotice, setMinimumNotice] = useState("3");
  const [bookingHorizon, setBookingHorizon] = useState("14");
  const [saved, setSaved] = useState(false);
  const [confirmMonthReset, setConfirmMonthReset] = useState(false);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendar[]>([]);
  const [googleCalendarStatus, setGoogleCalendarStatus] = useState<"loading" | "disconnected" | "connected" | "error">("loading");
  const [selectedCalendarId, setSelectedCalendarId] = useState("");
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [calendarMessage, setCalendarMessage] = useState("");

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
      const rawOverrides = window.localStorage.getItem(exceptionsStorageKey);
      if (rawOverrides) setDateOverrides(JSON.parse(rawOverrides));
    } catch { /* Ignore invalid demo data and keep defaults. */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadGoogleCalendars() {
      try {
        const response = await fetch("/api/private/google-calendar/calendars", { cache: "no-store" });
        if (cancelled) return;
        if (response.status === 404) { setGoogleCalendarStatus("disconnected"); return; }
        if (!response.ok) throw new Error("Google Calendar unavailable");
        const data = await response.json();
        setGoogleCalendars(data.calendars ?? []);
        setSelectedCalendarId(data.selectedCalendarId ?? "");
        setGoogleCalendarStatus("connected");
      } catch {
        if (!cancelled) setGoogleCalendarStatus("error");
      }
    }
    void loadGoogleCalendars();
    const result = new URLSearchParams(window.location.search).get("googleCalendar");
    if (result === "connected") setCalendarMessage(t("Google-акаунт успішно підключено. Оберіть календар для занять."));
    if (result === "error") setCalendarMessage(t("Не вдалося підключити Google Calendar. Спробуйте ще раз."));
    return () => { cancelled = true; };
  }, []);

  async function selectGoogleCalendar(calendarId: string) {
    setSelectedCalendarId(calendarId);
    setCalendarBusy(true);
    setCalendarMessage("");
    try {
      const response = await fetch("/api/private/google-calendar/calendar", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calendarId }),
      });
      if (!response.ok) throw new Error("Could not save calendar");
      setCalendarMessage(t("Календар для синхронізації збережено."));
    } catch {
      setCalendarMessage(t("Не вдалося зберегти вибір. Оновіть сторінку та спробуйте ще раз."));
    } finally {
      setCalendarBusy(false);
    }
  }

  async function disconnectGoogleCalendar() {
    if (!window.confirm(t("Відключити Google Calendar? Події, які вже створені в календарі, залишаться там."))) return;
    setCalendarBusy(true);
    setCalendarMessage("");
    try {
      const response = await fetch("/api/private/google-calendar/connection", { method: "DELETE" });
      if (!response.ok) throw new Error("Could not disconnect Google Calendar");
      setGoogleCalendars([]);
      setSelectedCalendarId("");
      setGoogleCalendarStatus("disconnected");
      setCalendarMessage(t("Google Calendar відключено. Раніше створені події залишилися у вашому календарі."));
    } catch {
      setCalendarMessage(t("Не вдалося відключити Google Calendar. Спробуйте ще раз."));
    } finally {
      setCalendarBusy(false);
    }
  }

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

  function baseWorking(date: Date) {
    const dayKey = weekdayKeys[date.getDay()];
    return schedule[dayKey]?.enabled ?? false;
  }

  function isWorking(date: Date) {
    const key = dateKey(date);
    return dateOverrides[key] ?? baseWorking(date);
  }

  function toggleDate(date: Date) {
    const key = dateKey(date);
    setDateOverrides(current => {
      const next = { ...current };
      next[key] = !(current[key] ?? baseWorking(date));
      return next;
    });
    setSaved(false);
  }

  function resetMonthOverrides() {
    const prefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-`;
    setDateOverrides(current => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(prefix))));
    setSaved(false);
    setConfirmMonthReset(false);
  }

  function save() {
    window.localStorage.setItem(storageKey, JSON.stringify({ schedule, duration, buffer, minimumNotice, bookingHorizon }));
    window.localStorage.setItem(exceptionsStorageKey, JSON.stringify(dateOverrides));
    setSaved(true);
  }

  const firstWeekday = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const calendarCells: Array<Date | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1)),
  ];
  while (calendarCells.length % 7 !== 0) calendarCells.push(null);
  const monthLabel = new Intl.DateTimeFormat(language === "en" ? "en-GB" : "uk-UA", { month: "long", year: "numeric" }).format(month);

  return <div className="schedule-page">
    <a className="back" href="/private-test">{t("← До приватної зони")}</a>
    <header className="schedule-heading">
      <span className="eyebrow">INSTRUCTOR SETTINGS</span>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><h1>{t("Графік роботи")}</h1><a className="button secondary" href="/private-test/students">{t("Довідник учнів")}</a></div>
      <p>{t("Постійний тижневий шаблон. Він діє для всіх майбутніх дат, доки ви не зміните налаштування.")}</p>
    </header>

    <section className="schedule-card google-calendar-card">
      <div className="schedule-card-title"><div><h2>Google Calendar</h2><p>{t("Оберіть календар, у який надалі синхронізуватимуться заняття")}</p></div></div>
      {googleCalendarStatus === "loading" && <p className="google-calendar-muted">{t("Перевіряємо підключення…")}</p>}
      {googleCalendarStatus === "disconnected" && <><p className="google-calendar-muted">{t("Google-акаунт ще не підключено.")}</p><form method="post" action="/api/private/google-calendar/connect"><button className="button" type="submit">{t("Підключити Google Calendar")}</button></form></>}
      {googleCalendarStatus === "connected" && <>
        <div className="google-calendar-connected"><span className="dot" /> {t("Google Calendar підключено")}</div>
        <label className="google-calendar-label" htmlFor="google-calendar-select">{t("Календар для занять")}</label>
        <select id="google-calendar-select" className="google-calendar-select" value={selectedCalendarId} disabled={calendarBusy || googleCalendars.length === 0} onChange={event => void selectGoogleCalendar(event.target.value)}>
          <option value="">{googleCalendars.length ? "Оберіть календар" : "Немає доступних календарів"}</option>
          {googleCalendars.map(calendar => <option key={calendar.id} value={calendar.id}>{calendar.summary}{calendar.primary ? " (основний)" : ""}</option>)}
        </select>
        <div className="google-calendar-actions">
          <form method="post" action="/api/private/google-calendar/connect"><button className="button secondary" type="submit">{t("Перепідключити акаунт")}</button></form>
          <button className="button secondary" type="button" disabled={calendarBusy} onClick={() => void disconnectGoogleCalendar()}>{calendarBusy ? "Виконується…" : "Відключити Google Calendar"}</button>
        </div>
      </>}
      {googleCalendarStatus === "error" && <><p className="google-calendar-error">{t("Не вдалося завантажити стан Google Calendar. Перевірте підключення та спробуйте оновити сторінку.")}</p><button className="button secondary" type="button" onClick={() => window.location.reload()}>{t("Оновити")}</button></>}
      {calendarMessage && <p className="google-calendar-message" role="status">{t(calendarMessage)}</p>}
      <p className="google-calendar-note">{t("Синхронізація одностороння: заняття з Instructor Pro передаються до вибраного Google Calendar. Зміни в Google Calendar не переносяться назад.")}</p>
    </section>

    <LessonsCalendarPanel />

    <section className="schedule-card">
      <div className="schedule-card-title"><div><h2 id="working-days-hours" style={{ scrollMarginTop: 88 }}>{t("Робочі дні та години")}</h2><p>{t("Для одного дня можна додати кілька робочих проміжків і перерв")}</p></div></div>
      <div className="day-list">
        {days.map(([key, label]) => {
          const day = schedule[key];
          return <article className={`day-row ${day.enabled ? "" : "day-off"}`} key={key}>
            <div className="day-top">
              <label className="day-toggle"><input type="checkbox" checked={day.enabled} onChange={e => updateDay(key, { enabled: e.target.checked })} /><strong>{t(label)}</strong></label>
              {!day.enabled && <span className="day-off-label">{t("Вихідний")}</span>}
            </div>
            {day.enabled && <div className="day-content">
              <div className="period-group">
                <span className="period-caption">{t("Робочий час")}</span>
                {day.periods.map((period, index) => <div className="time-range" key={`work-${index}`}>
                  <input aria-label={`${t(label)}: ${t("початок роботи")} ${index + 1}`} type="time" value={period.start} onChange={e => updatePeriod(key, "periods", index, { start: e.target.value })} />
                  <span>—</span>
                  <input aria-label={`${t(label)}: ${t("кінець роботи")} ${index + 1}`} type="time" value={period.end} onChange={e => updatePeriod(key, "periods", index, { end: e.target.value })} />
                  <button className="remove-time" type="button" aria-label="Видалити проміжок" onClick={() => removePeriod(key, "periods", index)}>×</button>
                </div>)}
                <button type="button" className="add-time" onClick={() => addPeriod(key, "periods")}>{t("＋ Додати робочий проміжок")}</button>
              </div>
              <div className="period-group break-group">
                <span className="period-caption">{t("Перерви")}</span>
                {day.breaks.map((period, index) => <div className="time-range" key={`break-${index}`}>
                  <input aria-label={`${t(label)}: ${t("початок перерви")} ${index + 1}`} type="time" value={period.start} onChange={e => updatePeriod(key, "breaks", index, { start: e.target.value })} />
                  <span>—</span>
                  <input aria-label={`${t(label)}: ${t("кінець перерви")} ${index + 1}`} type="time" value={period.end} onChange={e => updatePeriod(key, "breaks", index, { end: e.target.value })} />
                  <button className="remove-time" type="button" aria-label="Видалити перерву" onClick={() => removePeriod(key, "breaks", index)}>×</button>
                </div>)}
                <button type="button" className="add-time" onClick={() => addPeriod(key, "breaks")}>{t("＋ Додати перерву")}</button>
              </div>
            </div>}
          </article>;
        })}
      </div>
    </section>

    <section className="schedule-card">
      <div className="schedule-card-title">
        <div><h2>{t("Календар на окремі дати")}</h2><p>{t("Натисніть на дату, щоб увімкнути або вимкнути робочий день")}</p></div>
      </div>
      <div className="month-toolbar">
        <button type="button" className="month-nav" aria-label="Попередній місяць" onClick={() => setMonth(current => new Date(current.getFullYear(), current.getMonth() - 1, 1))}>‹</button>
        <strong>{monthLabel}</strong>
        <button type="button" className="month-nav" aria-label="Наступний місяць" onClick={() => setMonth(current => new Date(current.getFullYear(), current.getMonth() + 1, 1))}>›</button>
      </div>
      {!confirmMonthReset ? (
        <button type="button" className="reset-month" onClick={() => setConfirmMonthReset(true)}>{t("Скинути зміни цього місяця")}</button>
      ) : (
        <div className="reset-month-confirm" role="group" aria-label="Підтвердження скидання змін місяця">
          <p>{t("Повернути всі дати цього місяця до звичайного тижневого графіка?")}</p>
          <div>
            <button type="button" className="reset-cancel" onClick={() => setConfirmMonthReset(false)}>{t("Ні, залишити")}</button>
            <button type="button" className="reset-confirm" onClick={resetMonthOverrides}>{t("Так, скинути")}</button>
          </div>
        </div>
      )}
      <div className="month-calendar">
        {weekdays.map(day => <span className="month-weekday" key={day}>{t(day)}</span>)}
        {calendarCells.map((date, index) => {
          if (!date) return <span className="month-empty" key={`empty-${index}`} />;
          const key = dateKey(date);
          const overridden = Object.prototype.hasOwnProperty.call(dateOverrides, key);
          const working = isWorking(date);
          return <button
            type="button"
            key={key}
            className={`month-day ${working ? "is-working" : "is-off"} ${overridden ? "is-overridden" : ""}`}
            aria-label={`${date.toLocaleDateString(language === "en" ? "en-GB" : "uk-UA")}: ${working ? "робочий день" : "вихідний"}. Натисніть, щоб перемкнути`}
            aria-pressed={working}
            onClick={() => toggleDate(date)}
          >{date.getDate()}</button>;
        })}
      </div>
      <div className="month-legend">
        <span><i className="legend-dot working-dot" /> {t("Робочий")}</span>
        <span><i className="legend-dot off-dot" /> {t("Вихідний")}</span>
        <span><i className="legend-dot override-dot" /> {t("Змінений вручну")}</span>
      </div>
      <p className="calendar-help">{t("Зміни окремих дат мають пріоритет над тижневим шаблоном. Кольорова дата означає робочий день, сіра — вихідний, золота крапка — дату, змінену вручну. Щоб повернути всі дати місяця до тижневого шаблону, натисніть «Скинути зміни цього місяця».")}</p>
    </section>

    <section className="schedule-card">
      <h2>{t("Правила онлайн-запису")}</h2>
      <p className="schedule-help">{t("Ці параметри впливають на те, які вільні години побачить учень")}</p>
      <div className="rules-grid">
        <label>{t("Тривалість заняття")}<select value={duration} onChange={e => { setDuration(e.target.value); setSaved(false); }}><option value="60">{t("60 хвилин")}</option><option value="90">{t("90 хвилин")}</option><option value="120">{t("120 хвилин")}</option></select></label>
        <label>{t("Інтервал між заняттями")}<select value={buffer} onChange={e => { setBuffer(e.target.value); setSaved(false); }}><option value="0">{t("Без інтервалу")}</option><option value="15">{t("15 хвилин")}</option><option value="30">{t("30 хвилин")}</option></select></label>
        <label>{t("Мінімум часу до запису")}<select value={minimumNotice} onChange={e => { setMinimumNotice(e.target.value); setSaved(false); }}><option value="0">{t("Без обмеження")}</option><option value="1">{t("1 година")}</option><option value="3">{t("3 години")}</option><option value="6">{t("6 годин")}</option><option value="12">{t("12 годин")}</option><option value="24">{t("24 години")}</option></select></label>
        <label>{t("Запис наперед")}<select value={bookingHorizon} onChange={e => { setBookingHorizon(e.target.value); setSaved(false); }}><option value="7">{t("7 днів")}</option><option value="14">{t("14 днів")}</option><option value="21">{t("21 день")}</option><option value="30">{t("30 днів")}</option></select></label>
      </div>
    </section>

    <div className="schedule-save-row">
      <button type="button" className="button" onClick={save}>{t("Зберегти графік")}</button>
      {saved && <span className="saved-note">{t("✓ Збережено на цьому пристрої")}</span>}
    </div>
    <p className="schedule-demo-note">{t("Демонстраційний режим: тижневий графік і винятки для дат поки зберігаються лише в браузері цього пристрою. Вони ще не передаються в онлайн-сервіс і не змінюють реальну доступність запису.")}</p>
  </div>;
}
