"use client";

import { useMemo } from "react";

function parts(value: string) {
  const [date = "", time = "09:00"] = value.split("T");
  const [hour = "09", minute = "00"] = time.split(":");
  return { date, hour, minute };
}

export function SlotDateTimeInput({ value, onChange, stepMinutes, label }: {
  value: string; onChange: (value: string) => void; stepMinutes: number; label: string;
}) {
  const current = parts(value);
  const minutes = useMemo(() => {
    if (![15, 30, 60].includes(stepMinutes)) return Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
    return Array.from({ length: 60 / stepMinutes }, (_, i) => String(i * stepMinutes).padStart(2, "0"));
  }, [stepMinutes]);
  const update = (date: string, hour: string, minute: string) => onChange(`${date}T${hour}:${minute}`);
  const selectedMinute = minutes.includes(current.minute) ? current.minute : minutes[0];
  return <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <legend>{label}</legend>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(76px,.8fr) minmax(76px,.8fr)", gap: 8, marginTop: 6 }}>
      <input aria-label="Дата" required type="date" value={current.date} onChange={event => update(event.target.value, current.hour, selectedMinute)} style={{ width: "100%", minWidth: 0 }} />
      <select aria-label="Година" value={current.hour} onChange={event => update(current.date, event.target.value, selectedMinute)} style={{ width: "100%", minWidth: 0 }}>
        {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")).map(hour => <option key={hour} value={hour}>{hour}</option>)}
      </select>
      <select aria-label="Хвилини" value={selectedMinute} onChange={event => update(current.date, current.hour, event.target.value)} style={{ width: "100%", minWidth: 0 }}>
        {minutes.map(minute => <option key={minute} value={minute}>{minute}</option>)}
      </select>
    </div>
    <small style={{ display: "block", opacity: .7, marginTop: 4 }}>{stepMinutes > 0 ? `Крок ${stepMinutes} хв` : "Без обмежень"}</small>
  </fieldset>;
}
