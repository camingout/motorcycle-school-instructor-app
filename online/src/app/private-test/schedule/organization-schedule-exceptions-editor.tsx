"use client";

import { useEffect, useState } from "react";

type Exception = {
  id: string; overrideDate: string; isWorkingDay: boolean; note: string | null;
  intervals: { intervalType: "work" | "break"; startsAt: string; endsAt: string }[];
};

export function OrganizationScheduleExceptionsEditor() {
  const [items,setItems] = useState<Exception[]>([]);
  const [date,setDate] = useState("");
  const [working,setWorking] = useState(false);
  const [start,setStart] = useState("09:00");
  const [end,setEnd] = useState("18:00");
  const [breakEnabled,setBreakEnabled] = useState(false);
  const [breakStart,setBreakStart] = useState("13:00");
  const [breakEnd,setBreakEnd] = useState("14:00");
  const [note,setNote] = useState("");
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/organizations/schedule/overrides",{cache:"no-store"});
      const data = await response.json() as {overrides?:Exception[];error?:string};
      if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити винятки.");
      setItems(data.overrides ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Помилка завантаження."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{void load();},[]);

  async function save() {
    if (!date || saving) { setError("Оберіть дату."); return; }
    setSaving(true); setError(""); setMessage("");
    const intervals = working ? [
      {intervalType:"work",startsAt:start,endsAt:end},
      ...(breakEnabled ? [{intervalType:"break",startsAt:breakStart,endsAt:breakEnd}] : []),
    ] : [];
    try {
      const response = await fetch("/api/organizations/schedule/overrides",{
        method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({overrideDate:date,isWorkingDay:working,note,intervals}),
      });
      const data = await response.json() as {error?:string};
      if (!response.ok) throw new Error(data.error ?? "Не вдалося зберегти виняток.");
      setMessage("Виняток збережено."); await load();
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Помилка збереження."); }
    finally { setSaving(false); }
  }
  async function remove(value:string) {
    setError(""); setMessage("");
    try {
      const response=await fetch("/api/organizations/schedule/overrides?date="+encodeURIComponent(value),{method:"DELETE"});
      const data=await response.json() as {error?:string};
      if(!response.ok) throw new Error(data.error ?? "Не вдалося видалити виняток.");
      setMessage("Виняток видалено. Для цієї дати знову діє щотижневий графік."); await load();
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Помилка видалення."); }
  }

  return <section className="schedule-card" style={{marginBottom:20}}>
    <h2 style={{marginTop:0}}>Особливі дні мотошколи</h2>
    <p className="schedule-help">Свята, вихідні та разові зміни годин. Виняток діє лише на обрану дату й замінює щотижневий графік.</p>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:12,alignItems:"end"}}>
      <label style={{display:"grid",gap:4}}>Дата<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label style={{display:"flex",gap:8,alignItems:"center"}}><input type="checkbox" checked={working} onChange={e=>setWorking(e.target.checked)}/>Працюємо цього дня</label>
      {working ? <>
        <label style={{display:"grid",gap:4}}>Початок<input type="time" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label style={{display:"grid",gap:4}}>Завершення<input type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label>
        <label style={{display:"flex",gap:8,alignItems:"center"}}><input type="checkbox" checked={breakEnabled} onChange={e=>setBreakEnabled(e.target.checked)}/>Перерва</label>
        {breakEnabled ? <div style={{display:"flex",gap:6}}><input aria-label="Початок перерви" type="time" value={breakStart} onChange={e=>setBreakStart(e.target.value)}/><input aria-label="Кінець перерви" type="time" value={breakEnd} onChange={e=>setBreakEnd(e.target.value)}/></div> : null}
      </> : null}
      <label style={{display:"grid",gap:4}}>Примітка<input value={note} maxLength={240} onChange={e=>setNote(e.target.value)} placeholder="Наприклад, державне свято"/></label>
    </div>
    <div style={{marginTop:12}}><button className="button" type="button" disabled={saving || !date} onClick={save}>{saving?"Зберігаємо…":"Додати / оновити виняток"}</button></div>
    {loading ? <p>Завантажуємо…</p> : items.length ? <div style={{display:"grid",gap:8,marginTop:16}}>
      {items.map(item=><div key={item.id} style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap",borderTop:"1px solid var(--border, #ddd)",paddingTop:8}}>
        <div><strong>{item.overrideDate}</strong> — {item.isWorkingDay ? item.intervals.filter(x=>x.intervalType==="work").map(x=>x.startsAt+"–"+x.endsAt).join(", ") : "Вихідний"}{item.note ? <span> · {item.note}</span> : null}</div>
        <button className="button button-secondary" type="button" onClick={()=>void remove(item.overrideDate)}>Видалити</button>
      </div>)}
    </div> : <p>Особливих днів поки немає.</p>}
    {error ? <p role="alert" style={{color:"var(--danger, #b42318)"}}>{error}</p> : null}
    {message ? <p role="status">{message}</p> : null}
  </section>;
}
