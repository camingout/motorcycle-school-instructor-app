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

function money(value: string | null, currency: string) {
  if (value === null) return "Уточнюється";
  return new Intl.NumberFormat("uk-UA", { style: "currency", currency }).format(Number(value));
}

function Stepper({ step }: { step: number }) {
  const labels = ["Послуга", "Дата та час", "Контакти"];
  return <ol className="public-booking-steps" aria-label="Кроки запису">
    {labels.map((label, index) => <li key={label} className={step === index + 1 ? "active" : step > index + 1 ? "done" : ""}>
      <span>{step > index + 1 ? "✓" : index + 1}</span>{label}
    </li>)}
  </ol>;
}

export default function BookingWidget({ slug, embedded = false }: { slug: string; embedded?: boolean }) {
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
          label: (["нед.", "пон.", "вів.", "сер.", "чет.", "п’ят.", "суб."] as const)[parsed.getDay()],
          day: new Intl.DateTimeFormat("uk-UA", { day: "numeric" }).format(parsed),
          month: new Intl.DateTimeFormat("uk-UA", { month: "short" }).format(parsed),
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
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не вдалося надіслати заявку.");
      setRequestId(data.requestId);
      setStep(4);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Помилка надсилання заявки.");
    } finally {
      setSending(false);
    }
  }

  if (loading) return <div className="public-booking-widget" aria-busy="true">Завантажуємо доступні послуги…</div>;
  if (error && !catalog) return <div className="public-booking-widget" role="alert">{error}</div>;
  if (!catalog) return null;

  const themeClass = catalog.school.theme === "system" ? "" : `theme-${catalog.school.theme}`;
  return <section className={`public-booking-widget ${embedded ? "embedded" : ""} ${themeClass}`} style={{ "--booking-accent": catalog.school.accentColor } as CSSProperties}>
    {step < 4 && <header className="public-booking-header">
      <div><span className="public-booking-eyebrow">ОНЛАЙН-ЗАПИС</span><h2>{step === 1 ? "Оберіть заняття" : step === 2 ? "Дата та час" : "Ваші контактні дані"}</h2></div>
      {step > 1 && <button type="button" className="public-booking-back" onClick={() => setStep(step - 1)}>← Назад</button>}
    </header>}
    {step < 4 && <Stepper step={step} />}
    {step === 1 && <>
      {catalog.locations.length > 1 && <label className="public-booking-location">Філія або локація
        <select value={schoolId} onChange={(event) => setSchoolId(event.target.value)}>
          {catalog.locations.map((location) => <option key={location.id} value={location.id}>{location.name}{location.address ? ` — ${location.address}` : ""}</option>)}
        </select>
      </label>}
      <div className="public-booking-columns">
        <section className="public-booking-card"><h3>Разові заняття</h3>
          {lessons.length ? lessons.map((entry) => <button type="button" className="public-booking-item" key={entry.id} onClick={() => chooseItem("lesson", entry)}>
            <span><strong>{entry.name}</strong><small>{entry.durationMinutes ? `${entry.durationMinutes} хв` : "Тривалість уточнюється"}</small></span>
            <span className="public-booking-price">{money(entry.priceAmount, entry.currency)} <b>›</b></span>
          </button>) : <p className="public-booking-empty">Наразі немає опублікованих разових занять.</p>}
        </section>
        <section className="public-booking-card"><h3>Навчальні курси</h3>
          {courses.length ? courses.map((entry) => <button type="button" className="public-booking-item" key={entry.id} onClick={() => chooseItem("course", entry)}>
            <span><strong>{entry.name}</strong><small>{entry.durationMinutes} хв · {entry.totalLessons} занять</small></span>
            <span className="public-booking-price">{money(entry.priceAmount, entry.currency)} <b>›</b></span>
          </button>) : <p className="public-booking-empty">Наразі немає опублікованих курсів.</p>}
        </section>
      </div>
    </>}
    {step === 2 && item && <>
      <div className="public-booking-selected"><strong>{item.value.name}</strong><span>{`${item.value.durationMinutes} хв · ${item.type === "course" ? `${item.value.totalLessons} занять` : "заняття"}`} · {money(item.value.priceAmount, item.value.currency)}</span></div>
      <section className="public-booking-date-picker" aria-label="Доступні дати">
        <div className="public-booking-date-heading"><h3>Оберіть дату</h3><small>Доступність на найближчі 14 днів</small></div>
        {datesLoading ? <p className="public-booking-date-loading">Перевіряємо графіки та шукаємо вільні дати…</p> :
          availableDates.length ? <>
            <button type="button" className="public-booking-mobile-date-trigger" onClick={() => setDatePopupOpen(true)}>
              <span>{date ? "Обрана дата: " + new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", weekday: "long" }).format(new Date(date + "T12:00:00")) : "Показати доступні дати"}</span><b>⌄</b>
            </button>
            <div className="public-booking-date-grid">
              {availableDates.map((available) => <button type="button" key={available.value}
                className={"public-booking-date-option " + (date === available.value ? "selected " : "") + (available.weekend ? "weekend" : "")}
                aria-pressed={date === available.value} onClick={() => loadSlots(available.value)}>
                <span>{available.label}</span><strong>{available.day}</strong><small>{available.month}</small>
                <em>{available.slotCount} {available.slotCount === 1 ? "час" : available.slotCount < 5 ? "часи" : "часів"}</em>
              </button>)}
            </div>
            {datePopupOpen && <div className="public-booking-date-modal" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setDatePopupOpen(false); }}>
              <section className="public-booking-date-modal-panel" role="dialog" aria-modal="true" aria-labelledby="public-booking-date-modal-title">
                <header><div><h3 id="public-booking-date-modal-title">Доступні дати</h3><p>Вихідні позначені окремим кольором</p></div>
                  <button type="button" aria-label="Закрити" onClick={() => setDatePopupOpen(false)}>×</button></header>
                <div className="public-booking-date-modal-grid">
                  {availableDates.map((available) => <button type="button" key={available.value}
                    className={"public-booking-date-option " + (date === available.value ? "selected " : "") + (available.weekend ? "weekend" : "")}
                    aria-pressed={date === available.value} onClick={() => { setDatePopupOpen(false); void loadSlots(available.value); }}>
                    <span>{available.label}</span><strong>{available.day}</strong><small>{available.month}</small>
                    <em>{available.slotCount} {available.slotCount === 1 ? "час" : available.slotCount < 5 ? "часи" : "часів"}</em>
                  </button>)}
                </div>
                <div className="public-booking-weekend-legend"><span></span> Вихідний день</div>
              </section>
            </div>}
          </> : <p className="public-booking-no-dates">На найближчі 14 днів вільних дат немає. Спробуйте пізніше або зв’яжіться зі школою.</p>}
      </section>
      {date && <div className="public-booking-times"><h3>Доступний час</h3>
        {slotsLoading ? <p>Шукаємо вільні години…</p> : slots.length ? <div className="public-booking-slot-grid">{slots.map((slot) => <button type="button" key={slot.startsAt + slot.instructorId} className={selectedSlot?.startsAt === slot.startsAt && selectedSlot?.instructorId === slot.instructorId ? "selected" : ""} onClick={() => setSelectedSlot(slot)}>{slot.time}</button>)}</div> : <p>На цю дату вільного часу немає. Спробуйте інший день.</p>}
      </div>}
      <button type="button" className="public-booking-primary" disabled={!selectedSlot} onClick={() => setStep(3)}>Далі</button>
    </>}
    {step === 3 && item && selectedSlot && <form className="public-booking-contact" onSubmit={submit}>
      <div className="public-booking-summary"><strong>Ваш запис</strong><span>{item.value.name}</span><span>{date} · {selectedSlot.time}</span><b>{money(item.value.priceAmount, item.value.currency)}</b></div>
      <label>Ваше ім’я *<input autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Телефон *<input type="tel" autoComplete="tel" required maxLength={32} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+380…" /></label>
      <label>Email (необов’язково)<input type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label className="public-booking-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />Я погоджуюся на обробку персональних даних відповідно до <a href={catalog.school.privacyPolicyUrl} target="_blank" rel="noreferrer">політики конфіденційності</a>.</label>
      <p className="public-booking-pending">Після надсилання заявка очікуватиме підтвердження адміністратора. Час не бронюється до підтвердження.</p>
      <button className="public-booking-primary" type="submit" disabled={sending || !consent}>{sending ? "Надсилаємо…" : "Надіслати заявку"}</button>
    </form>}
    {step === 4 && <div className="public-booking-success" role="status"><span aria-hidden="true">✓</span><h2>Заявку надіслано</h2><strong>Очікує підтвердження</strong><p>Адміністратор школи зв’яжеться з вами для підтвердження запису.</p><small>Номер заявки: {requestId}</small>{item && <div className="public-booking-summary"><b>{item.value.name}</b><span>{date} · {selectedSlot?.time}</span></div>}</div>}
    {error && <p className="public-booking-error" role="alert">{error}</p>}
    {step < 4 && <footer className="public-booking-footer">Заявка не є підтвердженим бронюванням. Потрібне підтвердження адміністратора.</footer>}
  </section>;
}
