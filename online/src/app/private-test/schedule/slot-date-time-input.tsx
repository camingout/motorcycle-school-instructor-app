"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Interval = { startsAt: string; endsAt: string };
type OccupiedLesson = { startsAt: string; endsAt: string; status: string };

function parts(value: string) {
  const [date = "", time = "09:00"] = value.split("T");
  const [hour = "09", minute = "00"] = time.split(":");
  return { date, hour, minute };
}
function toMinutes(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}
function localDateKey(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function localTimeMinutes(value: string) {
  const date = new Date(value);
  return date.getHours() * 60 + date.getMinutes();
}

export function SlotDateTimeInput({ value, onChange, stepMinutes, label, durationMinutes = 60, instructorId, schoolId }: {
  value: string;
  onChange: (value: string) => void;
  stepMinutes: number;
  label: string;
  durationMinutes?: number;
  instructorId: string;
  schoolId?: string;
}) {
  const current = parts(value);
  const [intervals, setIntervals] = useState<Interval[] | null>(null);
  const [availabilityLoaded, setAvailabilityLoaded] = useState(false);
  const [availabilityFailed, setAvailabilityFailed] = useState(false);
  const [occupiedLessons, setOccupiedLessons] = useState<OccupiedLesson[]>([]);
  const currentValueRef = useRef(value);
  currentValueRef.current = value;

  useEffect(() => {
    let active = true;
    setAvailabilityLoaded(false);
    setAvailabilityFailed(false);
    setIntervals(null);
    setOccupiedLessons([]);
    const query = new URLSearchParams({ date: current.date });
    if (instructorId) query.set("instructorId", instructorId);
    if (schoolId) query.set("schoolId", schoolId);
    fetch(`/api/private/lessons/availability?${query.toString()}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("availability unavailable")))
      .then(data => {
        if (active) {
          setIntervals(Array.isArray(data.intervals) ? data.intervals : data.intervals === null ? null : []);
          setOccupiedLessons(Array.isArray(data.instructorLessons) ? data.instructorLessons : []);
        }
      })
      .catch(() => {
        if (active) {
          setIntervals([]);
          setAvailabilityFailed(true);
        }
      })
      .finally(() => { if (active) setAvailabilityLoaded(true); });
    return () => { active = false; };
  }, [current.date, instructorId, schoolId]);

  const slots = useMemo(() => {
    if (!current.date || !Number.isFinite(durationMinutes) || durationMinutes <= 0) return [];
    const step = [15, 30, 60].includes(stepMinutes) ? stepMinutes : 1;
    const occupied = occupiedLessons
      .filter(lesson => localDateKey(lesson.startsAt) === current.date)
      .map(lesson => ({ start: localTimeMinutes(lesson.startsAt), end: localTimeMinutes(lesson.endsAt) }));
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const isPastDate = current.date < todayKey;
    const earliest = current.date === todayKey ? today.getHours() * 60 + today.getMinutes() : 0;

    const result: string[] = [];
    // Historical dates remain selectable for reviewing or correcting records,
    // even if no working-hours schedule exists for that date. Do not apply
    // today's availability rules or auto-pick a slot for a past date.
    const windows = isPastDate
      ? [{ startsAt: "00:00", endsAt: "24:00" }]
      : intervals ?? [];
    for (const interval of windows) {
      const start = toMinutes(interval.startsAt);
      const end = interval.endsAt === "24:00" ? 1440 : toMinutes(interval.endsAt);
      for (let minute = Math.max(Math.ceil(start / step) * step, Math.ceil(earliest / step) * step);
        minute + durationMinutes <= end;
        minute += step) {
        const finish = minute + durationMinutes;
        const overlaps = occupied.some(item => item.start < finish && item.end > minute);
        if (!overlaps) result.push(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
      }
    }
    return Array.from(new Set(result)).sort();
  }, [intervals, stepMinutes, durationMinutes, occupiedLessons, current.date]);

  const hours = Array.from(new Set(slots.map(slot => slot.slice(0, 2))));
  const selectedHour = hours.includes(current.hour) ? current.hour : hours[0] ?? "";
  const minutes = slots.filter(slot => slot.startsWith(`${selectedHour}:`)).map(slot => slot.slice(3));
  const selectedMinute = minutes.includes(current.minute) ? current.minute : minutes[0] ?? "";
  const update = (date: string, hour: string, minute: string) => {
    if (hour && minute) onChange(`${date}T${hour}:${minute}`);
  };

  // On opening, or when date, instructor, or duration changes, choose the
  // earliest genuinely available slot. Never change the date or instructor.
  useEffect(() => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    if (!availabilityLoaded || current.date < todayKey || !slots.length) return;
    const firstAvailable = slots[0];
    if (currentValueRef.current.slice(11, 16) !== firstAvailable) {
      onChange(`${current.date}T${firstAvailable}`);
    }
  }, [availabilityLoaded, slots, current.date, onChange]);

  return <fieldset className="lesson-date-time-fieldset">
    <legend>{label}</legend>
    <div className="lesson-date-time-controls">
      <input aria-label="Дата" required type="date" value={current.date} onChange={event => {
        const nextDate = event.target.value;
        onChange(`${nextDate}T${current.hour}:${current.minute}`);
      }} />
      <select aria-label="Година" value={selectedHour} disabled={!availabilityLoaded || hours.length === 0} onChange={event => update(current.date, event.target.value, minutes[0] ?? "")}>
        {hours.map(hour => <option key={hour} value={hour}>{hour}</option>)}
      </select>
      <select aria-label="Хвилини" value={selectedMinute} disabled={!availabilityLoaded || minutes.length === 0} onChange={event => update(current.date, selectedHour, event.target.value)}>
        {minutes.map(minute => <option key={minute} value={minute}>{minute}</option>)}
      </select>
    </div>
    <small className="lesson-date-time-help" role="status" aria-live="polite">
      {!availabilityLoaded ? "Завантаження доступного часу…" :
        availabilityFailed ? "Не вдалося перевірити вільний час. Спробуйте змінити дату або повторити пізніше." :
        current.date < (() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; })()
          ? "Минулу дату можна переглядати й вибирати вручну; автоматичний підбір часу для неї вимкнено." :
        intervals === null ? "Для цієї дати не налаштовано графік мотошколи або інструктора." :
        slots.length === 0 ? "На цю дату в обраного інструктора немає вільного часу. Змініть дату або оберіть іншого інструктора." :
        `Перший вільний час підібрано автоматично · крок ${stepMinutes > 0 ? stepMinutes : 1} хв`}
    </small>
  </fieldset>;
}
