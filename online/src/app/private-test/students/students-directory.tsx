"use client";

import { useEffect, useMemo, useState } from "react";
import { StudentContactFields } from "../schedule/student-contact-fields";

type Student = { id: string; fullName: string; phone: string | null; email: string | null; telegram: string | null };

export function StudentsDirectory() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [telegram, setTelegram] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadStudents() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/private/students", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити учнів.");
      setStudents(data.students ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Помилка завантаження учнів.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void loadStudents(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("uk");
    if (!needle) return students;
    return students.filter(student =>
      [student.fullName, student.phone ?? "", student.email ?? "", student.telegram ?? ""]
        .some(value => value.toLocaleLowerCase("uk").includes(needle))
    );
  }, [students, query]);

  function startEdit(student: Student) {
    setEditingId(student.id);
    setName(student.fullName);
    setPhone(student.phone ?? "");
    setEmail(student.email ?? "");
    setTelegram(student.telegram ?? "");
    setError(""); setMessage("");
  }

  function cancelEdit() { setEditingId(null); setName(""); setPhone(""); setEmail(""); setTelegram(""); }

  async function saveStudent() {
    if (!editingId || !name.trim()) { setError("Вкажіть ім’я учня."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/students", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingId, fullName: name, phone, email, telegram }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не вдалося зберегти зміни.");
      setStudents(current => current.map(student => student.id === editingId ? data.student : student)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, "uk")));
      cancelEdit(); setMessage("Дані учня оновлено.");
    } catch (e) { setError(e instanceof Error ? e.message : "Помилка збереження."); }
    finally { setBusy(false); }
  }

  return <div className="schedule-page">
    <a className="back" href="/private-test/schedule">← До графіка занять</a>
    <header className="schedule-heading">
      <span className="eyebrow">INSTRUCTOR PRO</span>
      <h1>Довідник учнів</h1>
      <p>Контактні дані учнів вашої організації. Оберіть учня, щоб переглянути або відредагувати інформацію.</p>
    </header>

    <section className="schedule-card">
      <div className="schedule-card-title">
        <div><h2>Учні</h2><p>{students.length ? `Усього: ${students.length}` : "Список учнів"}</p></div>
        <button className="button secondary" type="button" onClick={() => void loadStudents()} disabled={loading}>Оновити</button>
      </div>
      <input aria-label="Пошук учнів" type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder="Пошук за ім’ям, телефоном, email або Telegram" style={{ width: "100%", margin: "8px 0 16px" }} />
      {message && <p className="google-calendar-message" role="status">{message}</p>}
      {error && <p className="google-calendar-error" role="alert">{error}</p>}
      {loading ? <p className="google-calendar-muted">Завантажуємо список учнів…</p> :
        filtered.length === 0 ? <p className="google-calendar-muted">{students.length ? "За вашим запитом нікого не знайдено." : "Учнів поки немає. Додайте першого під час створення заняття."}</p> :
        <div style={{ display: "grid", gap: 10 }}>
          {filtered.map(student => <article key={student.id} style={{ border: "1px solid var(--border, #dfe3eb)", borderRadius: 12, padding: 14 }}>
            {editingId === student.id ? <>
              <div style={{ display: "grid", gap: 12 }}>
                <label>Ім’я та прізвище<input value={name} maxLength={160} onChange={event => setName(event.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
                <StudentContactFields phone={phone} onPhoneChange={setPhone} telegram={telegram} onTelegramChange={setTelegram} />
                <label>Email<input type="email" value={email} maxLength={254} onChange={event => setEmail(event.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className="button" type="button" disabled={busy || !name.trim()} onClick={() => void saveStudent()}>{busy ? "Зберігаємо…" : "Зберегти"}</button>
                  <button className="button secondary" type="button" disabled={busy} onClick={cancelEdit}>Скасувати</button>
                </div>
              </div>
            </> : <>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <strong>{student.fullName}</strong>
                  <div style={{ display: "grid", gap: 4, marginTop: 8, color: "var(--muted, #667085)", fontSize: 14 }}>
                    {student.phone && <span>Телефон: {student.phone}</span>}
                    {student.email && <span>Email: {student.email}</span>}
                    {student.telegram && <span>Telegram: {student.telegram}</span>}
                    {!student.phone && !student.email && !student.telegram && <span>Контактні дані не вказані</span>}
                  </div>
                </div>
                <button className="button secondary" type="button" onClick={() => startEdit(student)}>Редагувати</button>
              </div>
            </>}
          </article>)}
        </div>}
    </section>
  </div>;
}
