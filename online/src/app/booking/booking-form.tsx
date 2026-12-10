"use client";

import { useState, type FormEvent } from "react";

const demoSlots = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];
const durations = [60, 90, 120];

export default function BookingForm() {
  const [date, setDate] = useState("");
  const [duration, setDuration] = useState(60);
  const [slot, setSlot] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <form className="booking-form" onSubmit={handleSubmit}>
      <div className="form-section">
        <div className="section-heading"><span>01</span><div><h2>Коли вам зручно?</h2><p>Оберіть дату та тривалість заняття</p></div></div>
        <label className="field-label" htmlFor="booking-date">Дата заняття</label>
        <input id="booking-date" className="field-control" type="date" value={date} onChange={(event) => { setDate(event.target.value); setSlot(""); setSubmitted(false); }} required />
        <span className="field-label duration-label">Тривалість</span>
        <div className="choice-row">
          {durations.map((minutes) => (
            <button key={minutes} type="button" className={duration === minutes ? "choice active" : "choice"} onClick={() => { setDuration(minutes); setSlot(""); setSubmitted(false); }}>
              {minutes === 60 ? "1 год" : minutes === 90 ? "1,5 год" : "2 год"}
            </button>
          ))}
        </div>
        <span className="field-label slots-label">Доступний час <span className="demo-tag">демо</span></span>
        <div className="slots-grid">
          {demoSlots.map((time) => (
            <button key={time} type="button" className={slot === time ? "slot active" : "slot"} onClick={() => { setSlot(time); setSubmitted(false); }}>
              {time}
            </button>
          ))}
        </div>
      </div>

      <div className="form-divider" />

      <div className="form-section">
        <div className="section-heading"><span>02</span><div><h2>Ваші контакти</h2><p>Щоб інструктор міг зв’язатися з вами</p></div></div>
        <label className="field-label" htmlFor="student-name">Ім’я</label>
        <input id="student-name" className="field-control" type="text" autoComplete="name" placeholder="Як до вас звертатися" value={name} onChange={(event) => { setName(event.target.value); setSubmitted(false); }} required />
        <label className="field-label contact-label" htmlFor="student-phone">Номер телефону</label>
        <input id="student-phone" className="field-control" type="tel" autoComplete="tel" inputMode="tel" placeholder="+380 __ ___ __ __" value={phone} onChange={(event) => { setPhone(event.target.value); setSubmitted(false); }} required />
      </div>

      <button className="button booking-submit" type="submit" disabled={!date || !slot || !name.trim() || !phone.trim()}>
        Сформувати демо-заявку <span aria-hidden="true">→</span>
      </button>
      {submitted && (
        <div className="booking-result" role="status">
          <strong>Демо-заявку сформовано</strong>
          <p>{name.trim()}, ви обрали {date.split("-").reverse().join(".")} о {slot}, заняття тривалістю {duration} хвилин.</p>
          <span>Це лише попередній перегляд. Заявку не надіслано інструктору.</span>
        </div>
      )}
    </form>
  );
}
