"use client";

import { useEffect, useRef, useState } from "react";
import BookingWidget from "@/app/booking/booking-widget";

type SchoolProfile = {
  school: { name: string; description: string | null; phone: string | null; email: string | null };
  locations: { id: string; name: string; address: string | null; isMain: boolean }[];
};

export default function PublicSchoolPage({ slug }: { slug: string }) {
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/public/schools/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Публічну сторінку школи не знайдено.");
        return response.json();
      })
      .then((data) => { if (active) setProfile(data); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Помилка завантаження."); });
    return () => { active = false; };
  }, [slug]);


  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = modalRef.current;
    const focusable = () => panel?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ) ?? [];
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const elements = Array.from(focusable());
      if (!elements.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      previousFocus?.focus();
    };
  }, [open]);

  if (error) return <main className="shell"><p role="alert">{error}</p></main>;
  if (!profile) return <main className="shell">Завантажуємо сторінку школи…</main>;

  return <main className="shell public-school-page">
    <a className="back" href="/">← Instructor Pro</a>
    <section className="booking-intro">
      <span className="eyebrow">МОТОШКОЛА • INSTRUCTOR PRO</span>
      <h1>{profile.school.name}</h1>
      {profile.school.description && <p>{profile.school.description}</p>}
      {profile.locations.map((location) => <p key={location.id}>{location.name}{location.address ? ` · ${location.address}` : ""}</p>)}
      {(profile.school.phone || profile.school.email) && <p>{[profile.school.phone, profile.school.email].filter(Boolean).join(" · ")}</p>}
      <button className="button" type="button" onClick={() => setOpen(true)}>Записатися</button>
    </section>
    {open && <div className="public-booking-modal" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div ref={modalRef} className="public-booking-modal-panel" role="dialog" aria-modal="true" aria-labelledby="public-booking-modal-title">
        <button type="button" className="public-booking-modal-close" aria-label="Закрити" onClick={() => setOpen(false)}>×</button>
        <h2 id="public-booking-modal-title" className="public-booking-modal-title">Онлайн-запис</h2>
        <BookingWidget slug={slug} />
      </div>
    </div>}
  </main>;
}
