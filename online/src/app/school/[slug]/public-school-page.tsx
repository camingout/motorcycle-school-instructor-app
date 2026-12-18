"use client";

import { useEffect, useRef, useState } from "react";
import BookingWidget from "@/app/booking/booking-widget";
import type { PublicSchoolProfile } from "@/lib/public-school-profile";
import "./public-school-page.css";

function instagramHref(value: string) {
  return value.startsWith("https://") ? value : `https://www.instagram.com/${value.replace(/^@/, "")}/`;
}

function money(amount: string | null, currency: string) {
  if (amount === null) return null;
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  return new Intl.NumberFormat("uk-UA", { style: "currency", currency }).format(value);
}

export default function PublicSchoolPage({ slug, profile }: { slug: string; profile: PublicSchoolProfile }) {
  const { school, locations, lessons, courses, instructors } = profile;
  const [open, setOpen] = useState(false);
  const [themeOverride, setThemeOverride] = useState<"light" | "dark" | null>(null);
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = modalRef.current;
    const focusable = () => panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [];
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Tab") {
        const elements = Array.from(focusable());
        if (!elements.length) return;
        if (event.shiftKey && document.activeElement === elements[0]) { event.preventDefault(); elements[elements.length - 1].focus(); }
        else if (!event.shiftKey && document.activeElement === elements[elements.length - 1]) { event.preventDefault(); elements[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKeyDown); document.body.style.overflow = ""; previousFocus?.focus(); };
  }, [open]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemPrefersDark(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const schoolTheme: "light" | "dark" = school.theme === "dark" ? "dark" : school.theme === "light" ? "light" : systemPrefersDark ? "dark" : "light";
  const activeTheme: "light" | "dark" = themeOverride ?? schoolTheme;
  const toggleTheme = () => setThemeOverride(activeTheme === "dark" ? "light" : "dark");
  const bookingButton = school.bookingEnabled && school.bookingHeaderEnabled;
  const bookingInline = school.bookingEnabled && school.bookingInlineEnabled;
  const showLessons = lessons.length > 0;
  const showCourses = courses.length > 0;
  const showInstructors = instructors.length > 0;

  return <main className={`shell public-school-page theme-${activeTheme}`} style={{ "--school-accent": school.accentColor } as React.CSSProperties} data-theme={activeTheme}>
    <header className="school-page-header">
      <a className="school-page-brand" href="/">MOTOINSTRUCTOR</a>
      <nav aria-label="Навігація сторінки">
        {locations.length > 0 && <a href="#locations">Адреси</a>}
        {(showLessons || showCourses) && <a href="#programs">Навчання</a>}
        <button type="button" className="school-page-theme-toggle" onClick={toggleTheme} aria-label={activeTheme === "dark" ? "Увімкнути світлу тему" : "Увімкнути темну тему"} title={activeTheme === "dark" ? "Світла тема" : "Темна тема"}>{activeTheme === "dark" ? "☀ Світла" : "☾ Темна"}</button>
        {bookingButton && <button type="button" onClick={() => setOpen(true)}>Записатися</button>}
      </nav>
    </header>
    <section className="school-page-intro">
      <p className="school-page-eyebrow">МОТОШКОЛА</p>
      <h1>{school.name}</h1>
      {school.description?.trim() && <p className="school-page-description">{school.description.trim()}</p>}
      {(school.contactName || school.phone || school.instagram) && <div className="school-page-contacts">
        {school.contactName && <span>{school.contactName}</span>}
        {school.phone && <a href={`tel:${school.phone.replace(/[^+\\d]/g, "")}`}>{school.phone}</a>}
        {school.instagram && <a href={school.instagram.startsWith("https://") ? school.instagram : `https://www.instagram.com/${school.instagram.replace(/^@/, "")}/`} target="_blank" rel="noreferrer">{school.instagram}</a>}
      </div>}
    </section>
    {(showLessons || showCourses) && <section className="school-page-section" id="programs">
      <div className="school-page-section-heading"><h2>Навчання</h2></div>
      {showLessons && <div className="school-page-catalog">{lessons.map((lesson) => <article className="school-page-card" key={lesson.id}>
        <h3>{lesson.name}</h3>{lesson.description?.trim() && <p>{lesson.description.trim()}</p>}
        <div className="school-page-card-meta"><span>{lesson.durationMinutes} хв</span>{money(lesson.priceAmount, lesson.currency) && <strong>{money(lesson.priceAmount, lesson.currency)}</strong>}</div>
      </article>)}</div>}
      {showCourses && <div className="school-page-catalog">{courses.map((course) => <article className="school-page-card" key={course.id}>
        <h3>{course.name}</h3>{course.description?.trim() && <p>{course.description.trim()}</p>}
        <div className="school-page-card-meta"><span>{course.totalLessons} занять · {course.durationMinutes} хв</span>{money(course.priceAmount, course.currency) && <strong>{money(course.priceAmount, course.currency)}</strong>}</div>
      </article>)}</div>}
    </section>}
    {showInstructors && <section className="school-page-section">
      <div className="school-page-section-heading"><h2>Інструктори</h2></div>
      <div className="school-page-instructors">{instructors.map((instructor) => <article className="school-page-instructor" key={instructor.id}>
        <span aria-hidden="true">{instructor.name.trim().charAt(0).toLocaleUpperCase("uk-UA")}</span><strong>{instructor.name}</strong>{instructor.instagram && <a href={instagramHref(instructor.instagram)} target="_blank" rel="noreferrer">Instagram</a>}
      </article>)}</div>
    </section>}
    {locations.length > 0 && <section className="school-page-section" id="locations">
      <div className="school-page-section-heading"><h2>Адреси</h2></div>
      <div className="school-page-locations">{locations.map((location) => <article className="school-page-location" key={location.id}>
        <strong>{location.name}</strong>{location.address?.trim() && <p>{location.address.trim()}</p>}
      </article>)}</div>
    </section>}
    {bookingInline && <section className="school-page-section" id="online-booking">
      <div className="school-page-section-heading"><h2>Онлайн-запис</h2></div><BookingWidget slug={slug} themeOverride={activeTheme} />
    </section>}
    {(school.contactName || school.phone || school.instagram || locations.length > 0 || school.privacyPolicyUrl) && <footer className="school-page-footer">
      <div><strong>{school.name}</strong>{school.contactName && <span>{school.contactName}</span>}{school.phone && <a href={`tel:${school.phone.replace(/[^+\\d]/g, "")}`}>{school.phone}</a>}{school.instagram && <a href={school.instagram.startsWith("https://") ? school.instagram : `https://www.instagram.com/${school.instagram.replace(/^@/, "")}/`} target="_blank" rel="noreferrer">{school.instagram}</a>}</div>
      {school.privacyPolicyUrl && <a href={school.privacyPolicyUrl} target="_blank" rel="noreferrer">Політика конфіденційності</a>}
      <small>Сторінка школи на Motoinstructor.app</small>
    </footer>}
    {bookingButton && open && <div className="school-booking-modal" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div ref={modalRef} className="school-booking-modal-panel" role="dialog" aria-modal="true" aria-labelledby="school-booking-title">
        <button type="button" className="school-booking-modal-close" aria-label="Закрити" onClick={() => setOpen(false)}>×</button>
        <h2 id="school-booking-title">Онлайн-запис</h2><BookingWidget slug={slug} themeOverride={activeTheme} />
      </div>
    </div>}
  </main>;
}
