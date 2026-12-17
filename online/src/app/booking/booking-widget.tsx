"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";

type CatalogItem = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  totalLessons?: number;
  priceAmount: string | null;
  currency: string;
  schoolIds: string[];
};
type Location = { id: string; name: string; address: string | null; isMain: boolean };
type Catalog = {
  school: {
    name: string; description: string | null; phone: string | null; email: string | null;
    privacyPolicyUrl: string; accentColor: string; theme: "system" | "light" | "dark";
  };
  locations: Location[];
  lessons: CatalogItem[];
  courses: CatalogItem[];
  instructors: { id: string; name: string; schoolIds: string[] }[];
};
type Slot = { startsAt: string; time: string; instructorId: string };
type AvailableDate = { value: string; label: string; day: string; month: string; slotCount: number; weekend: boolean };

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function datePlusDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateString(date);
}

function money(value: string | null, currency: string, locale = "uk-UA") {
  if (value === null) return "Уточнюється";
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(Number(value));
}

function Stepper({ step, t, language }: { step: number; language: "uk" | "en"; t: { stepService: string; stepDate: string; stepContacts: string } }) {
  const labels = [t.stepService, t.stepDate, t.stepContacts];
  return <ol className="public-booking-steps" aria-label={language === "uk" ? "Кроки запису" : "Booking steps"}>
    {labels.map((label, index) => <li key={label} className={step === index + 1 ? "active" : step > index + 1 ? "done" : ""}>
      <span>{step > index + 1 ? "✓" : index + 1}</span>{label}
    </li>)}
  </ol>;
}

export default function BookingWidget({ slug, embedded = false, themeOverride }: { slug: string; embedded?: boolean; themeOverride?: "light" | "dark" }) {
  const [language, setLanguage] = useState<"uk" | "en">("uk");
  const t = language === "uk" ? {
    eyebrow: "ОНЛАЙН-ЗАПИС", stepService: "Послуга", stepDate: "Дата та час", stepContacts: "Контакти",
    chooseLesson: "Оберіть заняття", chooseDateTime: "Дата та час", contactDetails: "Ваші контактні дані", back: "← Назад",
    location: "Філія або локація", oneOff: "Разові заняття", courses: "Навчальні курси",
    noLessons: "Наразі немає опублікованих разових занять.", noCourses: "Наразі немає опублікованих курсів.",
    durationUnknown: "Тривалість уточнюється", selectDate: "Оберіть дату", next14: "Доступність на найближчі 14 днів",
    checkingDates: "Перевіряємо графіки та шукаємо вільні дати…", selectedDate: "Обрана дата: ", showDates: "Показати доступні дати",
    availableDates: "Доступні дати", weekendLegend: "Вихідний день", noDates: "На найближчі 14 днів вільних дат немає. Спробуйте пізніше або зв’яжіться зі школою.",
    availableTime: "Доступний час", searchingTime: "Шукаємо вільні години…", noTime: "На цю дату вільного часу немає. Спробуйте інший день.",
    next: "Далі", booking: "Ваш запис", yourName: "Ваше ім’я *", phone: "Телефон *", email: "Email (необов’язково)",
    consent: "Я погоджуюся на обробку персональних даних відповідно до", privacy: "політики конфіденційності",
    pending: "Після надсилання заявка очікуватиме підтвердження адміністратора. Час не бронюється до підтвердження.",
    send: "Надіслати заявку", sending: "Надсилаємо…", sent: "Заявку надіслано", pendingShort: "Очікує підтвердження",
    adminContact: "Адміністратор школи зв’яжеться з вами для підтвердження запису.", requestNumber: "Номер заявки:",
    disclaimer: "Заявка не є підтвердженим бронюванням. Потрібне підтвердження адміністратора.",
    loading: "Завантажуємо доступні послуги…"
  } : {
    eyebrow: "ONLINE BOOKING", stepService: "Service", stepDate: "Date & time", stepContacts: "Contact details",
    chooseLesson: "Choose a lesson", chooseDateTime: "Date & time", contactDetails: "Your contact details", back: "← Back",
    location: "Branch or location", oneOff: "Single lessons", courses: "Training courses",
    noLessons: "There are no published single lessons at the moment.", noCourses: "There are no published courses at the moment.",
    durationUnknown: "Duration to be confirmed", selectDate: "Choose a date", next14: "Availability over the next 14 days",
    checkingDates: "Checking schedules and looking for available dates…", selectedDate: "Selected date: ", showDates: "Show available dates",
    availableDates: "Available dates", weekendLegend: "Weekend", noDates: "There are no available dates in the next 14 days. Please try again later or contact the school.",
    availableTime: "Available time", searchingTime: "Looking for available times…", noTime: "No available times on this date. Please try another day.",
    next: "Next", booking: "Your booking", yourName: "Your name *", phone: "Phone *", email: "Email (optional)",
    consent: "I agree to the processing of my personal data in accordance with the", privacy: "Privacy Policy",
    pending: "After submission, your request will await administrator confirmation. The time is not reserved until confirmed.",
    send: "Submit request", sending: "Submitting…", sent: "Request submitted", pendingShort: "Awaiting confirmation",
    adminContact: "The school administrator will contact you to confirm your booking.", requestNumber: "Request number:",
    disclaimer: "Your request is not a confirmed booking. Administrator confirmation is required.",
    loading: "Loading available services…"
  };
  const dateLocale = language === "uk" ? "uk-UA" : "en-GB";
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [step, setStep] = useState(1);
  const [item, setItem] = useState<{ type: "lesson" | "course"; value: CatalogItem } | null>(null);
  const [schoolId, setSchoolId] = useState("");
  const [date, setDate] = useState("");
  const [availableDates, setAvailableDates] = useState<AvailableDate[]>([]);
  const [datesLoading, setDatesLoading] = useState(false);
  const [datePopupOpen, setDatePopupOpen] = useState(false);
  const availabilityRequestRef = useRef(0);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [requestId, setRequestId] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/public/schools/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Не вдалося завантажити інформацію школи.");
        return response.json();
      })
      .then((data: Catalog) => {
        if (!active) return;
        setCatalog(data);
        const main = data.locations.find((location) => location.isMain) ?? data.locations[0];
        setSchoolId(main?.id ?? "");
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Помилка завантаження."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  const lessons = useMemo(() => (catalog?.lessons ?? []).filter((entry) => entry.schoolIds.includes(schoolId)), [catalog, schoolId]);
  const courses = useMemo(() => (catalog?.courses ?? []).filter((entry) => entry.schoolIds.includes(schoolId)), [catalog, schoolId]);
  async function chooseItem(type: "lesson" | "course", value: CatalogItem) {
    setItem({ type, value });
    setDate("");
    setDatePopupOpen(false);
    setAvailableDates([]);
    setSlots([]);
    setSelectedSlot(null);
    setStep(2);
    setError("");
    const requestId = ++availabilityRequestRef.current;
    setDatesLoading(true);
    try {
      // Use the same server-side availability rules for every day in the booking window.
      const dates = Array.from({ length: 15 }, (_, index) => datePlusDays(index));
      const results: (AvailableDate | null)[] = await Promise.all(dates.map(async (day): Promise<AvailableDate | null> => {
        const query = new URLSearchParams({ schoolId, itemType: type, itemId: value.id, date: day });
        const response = await fetch(`/api/public/schools/${encodeURIComponent(slug)}/availability?${query}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити доступні дати.");
        const daySlots: Slot[] = data.slots ?? [];
        if (!daySlots.length) return null;
        const parsed = new Date(`${day}T12:00:00`);
        return {
          value: day,
          label: new Intl.DateTimeFormat(dateLocale, { weekday: "short" }).format(parsed),
          day: new Intl.DateTimeFormat(dateLocale, { day: "numeric" }).format(parsed),
          month: new Intl.DateTimeFormat(dateLocale, { month: "short" }).format(parsed),
          slotCount: daySlots.length,
          weekend: [0, 6].includes(parsed.getDay()),
        } satisfies AvailableDate;
      }));
      if (requestId === availabilityRequestRef.current) {
        setAvailableDates(results.filter((entry): entry is AvailableDate => entry !== null));
      }
    } catch (cause) {
      if (requestId === availabilityRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "Не вдалося завантажити доступні дати.");
      }
    } finally {
      if (requestId === availabilityRequestRef.current) setDatesLoading(false);
    }
  }

  async function loadSlots(nextDate: string) {
    setDate(nextDate);
    setSelectedSlot(null);
    setSlots([]);
    if (!item || !schoolId || !nextDate) return;
    setSlotsLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ schoolId, itemType: item.type, itemId: item.value.id, date: nextDate });
      const response = await fetch(`/api/public/schools/${encodeURIComponent(slug)}/availability?${query}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити доступний час.");
      setSlots(data.slots ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Помилка завантаження часу.");
    } finally {
      setSlotsLoading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item || !selectedSlot || !consent) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/public/schools/${encodeURIComponent(slug)}/requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId, itemType: item.type, itemId: item.value.id,
          startsAt: selectedSlot.startsAt, instructorId: selectedSlot.instructorId,
          name: name.trim(), phone: phone.trim(), email: email.trim() || null,
          consent, website: "",
        }),
      });
      const responseText = await response.text();
      let data: { requestId?: string; error?: string } = {};
      try {
        data = responseText.trim() ? JSON.parse(responseText) as { requestId?: string; error?: string } : {};
      } catch {
        // Handle proxy/runtime errors that return HTML or an empty body instead of JSON.
      }
      if (!response.ok) {
        throw new Error(data.error ?? `Не вдалося надіслати заявку (HTTP ${response.status}). Спробуйте пізніше.`);
      }
      if (!data.requestId) {
        throw new Error("Сервер не повернув підтвердження створення заявки. Щоб уникнути дублювання, перевірте статус заявки у школи перед повторним надсиланням.");
      }
      setRequestId(data.requestId);
      setStep(4);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Помилка надсилання заявки.");
    } finally {
      setSending(false);
    }
  }

  if (loading) return <div className="public-booking-widget" aria-busy="true">{t.loading}</div>;
  if (error && !catalog) return <div className="public-booking-widget" role="alert">{error}</div>;
  if (!catalog) return null;

  const themeClass = `theme-${themeOverride ?? catalog.school.theme}`;
  return <section className={`public-booking-widget ${embedded ? "embedded" : ""} ${themeClass}`} style={{ "--booking-accent": catalog.school.accentColor } as CSSProperties}>
    <div className="public-booking-language" role="group" aria-label="Language"><button type="button" aria-pressed={language === "uk"} onClick={() => setLanguage("uk")}>UA</button><button type="button" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button></div>
    {step < 4 && <header className="public-booking-header">
      <div><span className="public-booking-eyebrow">{t.eyebrow}</span><h2>{step === 1 ? t.chooseLesson : step === 2 ? t.chooseDateTime : t.contactDetails}</h2></div>
      {step > 1 && <button type="button" className="public-booking-back" onClick={() => setStep(step - 1)}>{t.back}</button>}
    </header>}
    {step < 4 && <Stepper step={step} t={t} language={language} />}
    {step === 1 && <>
      {catalog.locations.length > 1 && <label className="public-booking-location">{t.location}
        <select value={schoolId} onChange={(event) => setSchoolId(event.target.value)}>
          {catalog.locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.address ? ` — ${location.address}` : ""}</option>)}
        </select>
      </label>}
      <div className="public-booking-columns">
        <section className="public-booking-card"><h3>{t.oneOff}</h3>
          {lessons.length ? lessons.map((entry) => <button type="button" className="public-booking-item" key={entry.id} onClick={() => chooseItem("lesson", entry)}>
            <span><strong>{entry.name}</strong><small>{entry.durationMinutes ? `${entry.durationMinutes} ${language === "uk" ? "хв" : "min"}` : t.durationUnknown}</small></span>
            <span className="public-booking-price">{money(entry.priceAmount, entry.currency, dateLocale)} <b>›</b></span>
          </button>) : <p className="public-booking-empty">{t.noLessons}</p>}
        </section>
        <section className="public-booking-card"><h3>{t.courses}</h3>
          {courses.length ? courses.map((entry) => <button type="button" className="public-booking-item" key={entry.id} onClick={() => chooseItem("course", entry)}>
            <span><strong>{entry.name}</strong><small>{entry.durationMinutes} {language === "uk" ? "хв" : "min"} · {entry.totalLessons} {language === "uk" ? "занять" : "lessons"}</small></span>
            <span className="public-booking-price">{money(entry.priceAmount, entry.currency)} <b>›</b></span>
          </button>) : <p className="public-booking-empty">{t.noCourses}</p>}
        </section>
      </div>
    </>}
    {step === 2 && item && <>
      <div className="public-booking-selected"><strong>{item.value.name}</strong><span>{`${item.value.durationMinutes} ${language === "uk" ? "хв" : "min"} · ${item.type === "course" ? `${item.value.totalLessons} ${language === "uk" ? "занять" : "lessons"}` : language === "uk" ? "заняття" : "lesson"}`} · {money(item.value.priceAmount, item.value.currency, dateLocale)}</span></div>
      <section className="public-booking-date-picker" aria-label={t.availableDates}>
        <div className="public-booking-date-heading"><h3>{t.selectDate}</h3><small>{t.next14}</small></div>
        {datesLoading ? <p className="public-booking-date-loading">{t.checkingDates}</p> :
          availableDates.length ? <>
            <button type="button" className="public-booking-mobile-date-trigger" onClick={() => setDatePopupOpen(true)}>
              <span>{date ? t.selectedDate + new Intl.DateTimeFormat(dateLocale, { day: "numeric", month: "long", weekday: "long" }).format(new Date(date + "T12:00:00")) : t.showDates}</span><b>⌄</b>
            </button>
            <div className="public-booking-date-grid">
              {availableDates.map((available) => <button type="button" key={available.value}
                className={"public-booking-date-option " + (date === available.value ? "selected " : "") + (available.weekend ? "weekend" : "")}
                aria-pressed={date === available.value} onClick={() => loadSlots(available.value)}>
                <span>{available.label}</span><strong>{available.day}</strong><small>{available.month}</small>
                <em>{available.slotCount} год.</em>
              </button>)}
            </div>
            {datePopupOpen && <div className="public-booking-date-modal" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setDatePopupOpen(false); }}>
              <section className="public-booking-date-modal-panel" role="dialog" aria-modal="true" aria-labelledby="public-booking-date-modal-title">
                <header><div><h3 id="public-booking-date-modal-title">{t.availableDates}</h3><p>{language === "uk" ? "Вихідні позначені окремим кольором" : "Weekends are highlighted"}</p></div>
                  <button type="button" aria-label={language === "uk" ? "Закрити" : "Close"} onClick={() => setDatePopupOpen(false)}>×</button></header>
                <div className="public-booking-date-modal-grid">
                  {availableDates.map((available) => <button type="button" key={available.value}
                    className={"public-booking-date-option " + (date === available.value ? "selected " : "") + (available.weekend ? "weekend" : "")}
                    aria-pressed={date === available.value} onClick={() => { setDatePopupOpen(false); void loadSlots(available.value); }}>
                    <span>{available.label}</span><strong>{available.day}</strong><small>{available.month}</small>
                    <em>{available.slotCount} год.</em>
                  </button>)}
                </div>
                <div className="public-booking-weekend-legend"><span></span> {t.weekendLegend}</div>
              </section>
            </div>}
          </> : <p className="public-booking-no-dates">{t.noDates}</p>}
      </section>
      {date && <div className="public-booking-times"><h3>{t.availableTime}</h3>
        {slotsLoading ? <p>{t.searchingTime}</p> : slots.length ? <div className="public-booking-slot-grid">{slots.map((slot) => <button type="button" key={slot.startsAt + slot.instructorId} className={selectedSlot?.startsAt === slot.startsAt && selectedSlot?.instructorId === slot.instructorId ? "selected" : ""} onClick={() => setSelectedSlot(slot)}>{slot.time}</button>)}</div> : <p>{t.noTime}</p>}
      </div>}
      <button type="button" className="public-booking-primary" disabled={!selectedSlot} onClick={() => setStep(3)}>{t.next}</button>
    </>}
    {step === 3 && item && selectedSlot && <form className="public-booking-contact" onSubmit={submit}>
      <div className="public-booking-summary"><strong>{t.booking}</strong><span>{item.value.name}</span><span>{date} · {selectedSlot.time}</span><b>{money(item.value.priceAmount, item.value.currency)}</b></div>
      <label>{t.yourName}<input autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{t.phone}<input type="tel" autoComplete="tel" required maxLength={32} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+380…" /></label>
      <label>{t.email}<input type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label className="public-booking-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />{t.consent} <a href={catalog.school.privacyPolicyUrl} target="_blank" rel="noreferrer">{t.privacy}</a>.</label>
      <p className="public-booking-pending">{t.pending}</p>
      <button className="public-booking-primary" type="submit" disabled={sending || !consent}>{sending ? t.sending : t.send}</button>
    </form>}
    {step === 4 && <div className="public-booking-success" role="status"><span aria-hidden="true">✓</span><h2>{t.sent}</h2><strong>{t.pendingShort}</strong><p>{t.adminContact}</p><small>{t.requestNumber} {requestId}</small>{item && <div className="public-booking-summary"><b>{item.value.name}</b><span>{date} · {selectedSlot?.time}</span></div>}</div>}
    {error && <p className="public-booking-error" role="alert">{error}</p>}
    {step < 4 && <footer className="public-booking-footer">{t.disclaimer}</footer>}
  </section>;
}
