"use client";


import { usePreferences } from "../../preferences-provider";
import { useEffect, useState } from "react";
import { LessonsCalendarPanel } from "./lessons-calendar-panel";

type Period = { start: string; end: string };
type Day = { enabled: boolean; periods: Period[]; breaks: Period[] };
type Schedule = Record<string, Day>;
type DateOverrides = Record<string, boolean>;
type GoogleCalendar = { id: string; summary: string; primary: boolean };
type InstructorMember = { id: string; email: string; fullName: string | null; role: string; status: string; instructorId: string | null; isCurrentUser: boolean };
type StoredInterval = { dayOfWeek: number; intervalType: "work" | "break"; startsAt: string; endsAt: string };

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
  const [instructors, setInstructors] = useState<InstructorMember[]>([]);
  const [canCreateProfile, setCanCreateProfile] = useState(false);
  const [selectedInstructorId, setSelectedInstructorId] = useState("");
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [profileCreating, setProfileCreating] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [scheduleMessage, setScheduleMessage] = useState("");
  const [dateOverrides, setDateOverrides] = useState<DateOverrides>({});
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [duration, setDuration] = useState("60");
  const [buffer, setBuffer] = useState("15");
  const [minimumNotice, setMinimumNotice] = useState("3");
  const [bookingHorizon, setBookingHorizon] = useState("14");
  const [slotStepMinutes, setSlotStepMinutes] = useState("15");
  const [saved, setSaved] = useState(false);
  const [confirmMonthReset, setConfirmMonthReset] = useState(false);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendar[]>([]);
  const [googleCalendarStatus, setGoogleCalendarStatus] = useState<"loading" | "disconnected" | "connected" | "error">("loading");
  const [selectedCalendarId, setSelectedCalendarId] = useState("");
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [calendarMessage, setCalendarMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadMembers() {
      try {
        const response = await fetch("/api/organizations/members", { cache: "no-store" });
        const data = await response.json() as { members?: InstructorMember[]; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити інструкторів.");
        const allMembers = data.members ?? [];
        if (!cancelled) setCanCreateProfile(allMembers.some(member => member.isCurrentUser && (member.role === "owner" || member.role === "admin") && !member.instructorId));
        const available = allMembers.filter((member) =>
          member.status === "active" && member.instructorId
        );
        if (!cancelled) {
          setInstructors(available);
          setSelectedInstructorId((current) => current || available[0]?.instructorId || "");
        }
      } catch (cause) {
        if (!cancelled) setScheduleError(cause instanceof Error ? cause.message : "Не вдалося завантажити інструкторів.");
      } finally {
        if (!cancelled) setScheduleLoading(false);
      }
    }
    void loadMembers();
    try {
      const rawOverrides = window.localStorage.getItem(exceptionsStorageKey);
      if (rawOverrides) setDateOverrides(JSON.parse(rawOverrides));
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const data = JSON.parse(raw);
        if (data.duration) setDuration(data.duration);
        if (data.buffer) setBuffer(data.buffer);
        if (data.minimumNotice) setMinimumNotice(data.minimumNotice);
        if (data.bookingHorizon) setBookingHorizon(data.bookingHorizon);
      }
    } catch { /* Ignore invalid browser-only demo settings. */ }
    return () => { cancelled = true; };
  }, [organizationId, storageKey, exceptionsStorageKey]);

  useEffect(() => {
    if (!selectedInstructorId) return;
    let cancelled = false;
    async function loadSchedule() {
      setScheduleLoading(true);
      setScheduleError("");
      setScheduleMessage("");
      try {
        const response = await fetch(`/api/organizations/instructors/schedule?instructorId=${encodeURIComponent(selectedInstructorId)}`, { cache: "no-store" });
        const data = await response.json() as { intervals?: StoredInterval[]; schedule?: { slotStepMinutes?: number } | null; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити графік.");
        if (data.schedule?.slotStepMinutes !== undefined) setSlotStepMinutes(String(data.schedule.slotStepMinutes));
        const next: Schedule = Object.fromEntries(days.map(([key], index) => [
          key,
          { enabled: false, periods: [], breaks: [] },
        ])) as Schedule;
        for (const item of data.intervals ?? []) {
          const key = weekdayKeys[item.dayOfWeek];
          if (!key) continue;
          const period = { start: item.startsAt.slice(0, 5), end: item.endsAt.slice(0, 5) };
          if (item.intervalType === "work") {
            next[key].enabled = true;
            next[key].periods.push(period);
          } else {
            next[key].breaks.push(period);
          }
        }
        if (!cancelled) setSchedule(data.intervals?.length ? next : defaults);
      } catch (cause) {
        if (!cancelled) setScheduleError(cause instanceof Error ? cause.message : "Не вдалося завантажити графік.");
      } finally {
        if (!cancelled) setScheduleLoading(false);
      }
    }
    void loadSchedule();
    return () => { cancelled = true; };
  }, [selectedInstructorId]);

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

  async function createMyInstructorProfile() {
    if (profileCreating) return;
    setProfileCreating(true);
    setScheduleError("");
    try {
      const response = await fetch("/api/organizations/instructors/self", { method: "POST" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося створити профіль інструктора.");
      window.location.reload();
    } catch (cause) {
      setScheduleError(cause instanceof Error ? cause.message : "Не вдалося створити профіль інструктора.");
      setProfileCreating(false);
    }
  }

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

  async function save() {
    if (!selectedInstructorId || scheduleSaving) return;
    setScheduleSaving(true);
    setScheduleError("");
    setScheduleMessage("");
    const intervals: StoredInterval[] = [];
    days.forEach(([key], index) => {
      const day = schedule[key];
      if (!day.enabled) return;
      for (const period of day.periods) intervals.push({
        dayOfWeek: (index + 1) % 7, intervalType: "work", startsAt: period.start, endsAt: period.end,
      });
      for (const period of day.breaks) intervals.push({
        dayOfWeek: (index + 1) % 7, intervalType: "break", startsAt: period.start, endsAt: period.end,
      });
    });
    try {
      const response = await fetch(`/api/organizations/instructors/schedule?instructorId=${encodeURIComponent(selectedInstructorId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Основний графік", timezone: "Europe/Kyiv", slotStepMinutes: Number(slotStepMinutes), intervals }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти графік.");
      window.localStorage.setItem(storageKey, JSON.stringify({ duration, buffer, minimumNotice, bookingHorizon }));
      window.localStorage.setItem(exceptionsStorageKey, JSON.stringify(dateOverrides));
      setSaved(true);
      setScheduleMessage(t("Тижневий графік збережено на сервері мотошколи."));
    } catch (cause) {
      setScheduleError(cause instanceof Error ? cause.message : "Не вдалося зберегти графік.");
      setSaved(false);
    } finally {
      setScheduleSaving(false);
    }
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
      <div className="schedule-card" style={{ marginTop: 16 }}>
        <label className="google-calendar-label" htmlFor="schedule-instructor-select">{t("Графік інструктора")}</label>
        {scheduleLoading && instructors.length === 0 ? <p>{t("Завантажуємо список інструкторів…")}</p> : null}
        <select id="schedule-instructor-select" className="google-calendar-select" value={selectedInstructorId}
          onChange={event => { setSelectedInstructorId(event.target.value); setSaved(false); }}
          disabled={scheduleLoading || instructors.length === 0}>
          <option value="">{t("Оберіть інструктора")}</option>
          {instructors.map(member => <option key={member.instructorId!} value={member.instructorId!}>{member.fullName || member.email}</option>)}
        </select>
        {instructors.length === 0 && !scheduleLoading ? <p className="schedule-help">{t("У цій мотошколі поки немає активних профілів інструкторів. Додайте інструктора або створіть профіль у керуванні учасниками.")}</p> : null}
        {canCreateProfile ? <button type="button" className="button secondary" onClick={() => void createMyInstructorProfile()} disabled={profileCreating}>{profileCreating ? t("Створюємо профіль…") : t("Створити мій профіль інструктора")}</button> : null}
      </div>
      {scheduleError ? <p className="google-calendar-error" role="alert">{t(scheduleError)}</p> : null}
      {scheduleMessage ? <p className="google-calendar-message" role="status">{t(scheduleMessage)}</p> : null}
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
      <h2>{t("Крок початку заняття")}</h2>
      <p className="schedule-help">{t("Визначає допустимі хвилини початку занять для цього інструктора. Якщо крок школи більший, застосовується крок школи.")}</p>
      <label>{t("Крок початку заняття (інструктор)")}<select value={slotStepMinutes} onChange={e => { setSlotStepMinutes(e.target.value); setSaved(false); }}><option value="0">{t("Без обмежень")}</option><option value="15">{t("15 хвилин")}</option><option value="30">{t("30 хвилин")}</option><option value="60">{t("60 хвилин")}</option></select></label>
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
    <p className="schedule-demo-note">{t("Тижневий графік і крок початку заняття інструктора зберігаються на сервері мотошколи. Календар винятків для окремих дат і параметри онлайн-запису поки залишаються локальними демонстраційними налаштуваннями.")}</p>
  </div>;
}
