"use client";

import { useEffect, useMemo, useState } from "react";

type Interval = { startsAt: string; endsAt: string };
function parts(value: string) {
  const [date = "", time = "09:00"] = value.split("T");
  const [hour = "09", minute = "00"] = time.split(":");
  return { date, hour, minute };
}
function toMinutes(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

export function SlotDateTimeInput({ value, onChange, stepMinutes, label, durationMinutes = 60 }: {
  value: string; onChange: (value: string) => void; stepMinutes: number; label: string; durationMinutes?: number;
}) {
  const current = parts(value);
  const [intervals, setIntervals] = useState<Interval[] | null>(null);
  const [availabilityLoaded, setAvailabilityLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    setAvailabilityLoaded(false);
    fetch(`/api/private/lessons/availability?date=${encodeURIComponent(current.date)}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("availability unavailable")))
      .then(data => { if (active) setIntervals(Array.isArray(data.intervals) ? data.intervals : null); })
      .catch(() => { if (active) setIntervals([]); })
      .finally(() => { if (active) setAvailabilityLoaded(true); });
    return () => { active = false; };
  }, [current.date]);

  const slots = useMemo(() => {
    const step = [15, 30, 60].includes(stepMinutes) ? stepMinutes : 1;
    // Manual lesson scheduling remains available even when the selected date has no\n    // configured working hours (or the school/instructor schedules do not overlap).\n    // The API accepts such lessons and returns an out-of-hours warning.\n    const windows = intervals?.length ? intervals : [{ startsAt: "00:00", endsAt: "24:00" }];
    const result: string[] = [];
    for (const interval of windows) {
      const start = toMinutes(interval.startsAt);
      const end = interval.endsAt === "24:00" ? 1440 : toMinutes(interval.endsAt);
      for (let minute = Math.ceil(start / step) * step; minute + durationMinutes <= end; minute += step) {
        result.push(`${String(Math.floor(minute / 60)).padStart(2,"0")}:${String(minute % 60).padStart(2,"0")}`);
      }
    }
    return Array.from(new Set(result)).sort();
  }, [intervals, stepMinutes, durationMinutes]);

  const hours = Array.from(new Set(slots.map(slot => slot.slice(0,2))));
  const selectedHour = hours.includes(current.hour) ? current.hour : hours[0] ?? "";
  const minutes = slots.filter(slot => slot.startsWith(`${selectedHour}:`)).map(slot => slot.slice(3));
  const selectedMinute = minutes.includes(current.minute) ? current.minute : minutes[0] ?? "";
  const update = (date: string, hour: string, minute: string) => {
    if (hour && minute) onChange(`${date}T${hour}:${minute}`);
  };

  useEffect(() => {
    if (!availabilityLoaded || !slots.length) return;
    const currentTime = `${current.hour}:${current.minute}`;
    if (!slots.includes(currentTime)) {
      const next = slots.find(slot => slot >= currentTime) ?? slots[0];
      onChange(`${current.date}T${next}`);
    }
  }, [availabilityLoaded, slots, current.date, current.hour, current.minute, onChange]);

  return <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <legend>{label}</legend>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(76px,.8fr) minmax(76px,.8fr)", gap: 8, marginTop: 6 }}>
      <input aria-label="Дата" required type="date" value={current.date} onChange={event => {
        const nextDate = event.target.value;
        onChange(`${nextDate}T${current.hour}:${current.minute}`);
      }} style={{ width: "100%", minWidth: 0 }} />
      <select aria-label="Година" value={selectedHour} disabled={!availabilityLoaded || hours.length === 0} onChange={event => update(current.date, event.target.value, minutes[0] ?? "")} style={{ width: "100%", minWidth: 0 }}>
        {hours.map(hour => <option key={hour} value={hour}>{hour}</option>)}
      </select>
      <select aria-label="Хвилини" value={selectedMinute} disabled={!availabilityLoaded || minutes.length === 0} onChange={event => update(current.date, selectedHour, event.target.value)} style={{ width: "100%", minWidth: 0 }}>
        {minutes.map(minute => <option key={minute} value={minute}>{minute}</option>)}
      </select>
    </div>
    <small style={{ display: "block", opacity: .7, marginTop: 4 }}>
      {!availabilityLoaded ? "Завантаження графіка…" : intervals?.length === 0 ? "На цю дату робочого часу немає — час можна вибрати вручну" : stepMinutes > 0 ? `Крок ${stepMinutes} хв · робочий час` : "Робочий час"}
    </small>
  </fieldset>;
}
