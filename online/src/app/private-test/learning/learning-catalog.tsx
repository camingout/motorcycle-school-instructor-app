"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePreferences } from "../../preferences-provider";

type LessonType = {
  id: string; name: string; description: string | null; defaultDurationMinutes: number | null;
  priceAmount: string | null; currency: string; courseLength: number | null; isActive: boolean;
};
type CourseTemplate = {
  id: string; lessonTypeId: string | null; name: string; totalLessons: number;
  description: string | null; priceAmount: string | null; currency: string; isActive: boolean;
};

export function LearningCatalog() {
  const { t } = usePreferences();
  const [lessonTypes, setLessonTypes] = useState<LessonType[]>([]);
  const [templates, setTemplates] = useState<CourseTemplate[]>([]);
  const [mode, setMode] = useState<"one_off" | "course">("one_off");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [typeName, setTypeName] = useState("");
  const [typeDuration, setTypeDuration] = useState("60");
  const [typePrice, setTypePrice] = useState("");
  const [courseName, setCourseName] = useState("");
  const [courseLength, setCourseLength] = useState("10");
  const [coursePrice, setCoursePrice] = useState("");
  const [courseTypeId, setCourseTypeId] = useState("");
  const [editingItem, setEditingItem] = useState<{ kind: "lesson_type" | "course_template"; id: string; name: string; description: string; duration: string; price: string; courseLength: string; totalLessons: string; lessonTypeId: string } | null>(null);

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/private/learning-catalog", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося завантажити навчальні програми."));
      setLessonTypes(data.lessonTypes ?? []);
      setTemplates(data.courseTemplates ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка завантаження.")); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function createItem(kind: "lesson_type" | "course_template") {
    const name = kind === "lesson_type" ? typeName.trim() : courseName.trim();
    if (!name) { setError(t("Вкажіть назву.")); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const body = kind === "lesson_type"
        ? { kind, name, defaultDurationMinutes: typeDuration || null, priceAmount: typePrice || null }
        : { kind, name, totalLessons: Number(courseLength), priceAmount: coursePrice || null, lessonTypeId: courseTypeId || null };
      const response = await fetch("/api/private/learning-catalog", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося зберегти."));
      if (kind === "lesson_type") setTypeName("");
      else setCourseName("");
      setMessage(kind === "lesson_type" ? t("Разове заняття створено.") : t("Курс створено."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка збереження.")); }
    finally { setBusy(false); }
  }

  function beginEdit(kind: "lesson_type" | "course_template", item: LessonType | CourseTemplate) {
    const isType = kind === "lesson_type";
    setEditingItem({
      kind, id: item.id, name: item.name, description: item.description ?? "",
      duration: isType ? String((item as LessonType).defaultDurationMinutes ?? "") : "",
      price: item.priceAmount ?? "",
      courseLength: "",
      totalLessons: isType ? "" : String((item as CourseTemplate).totalLessons),
      lessonTypeId: isType ? "" : ((item as CourseTemplate).lessonTypeId ?? ""),
    });
  }

  async function saveEdit() {
    if (!editingItem || !editingItem.name.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const body = editingItem.kind === "lesson_type"
        ? { kind: editingItem.kind, id: editingItem.id, name: editingItem.name, description: editingItem.description, defaultDurationMinutes: editingItem.duration || null, priceAmount: editingItem.price || null }
        : { kind: editingItem.kind, id: editingItem.id, name: editingItem.name, description: editingItem.description, totalLessons: Number(editingItem.totalLessons), priceAmount: editingItem.price || null, lessonTypeId: editingItem.lessonTypeId || null };
      const response = await fetch("/api/private/learning-catalog", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося оновити запис."));
      setEditingItem(null); setMessage(t("Зміни збережено.")); await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка оновлення.")); }
    finally { setBusy(false); }
  }

  async function toggleActive(kind: "lesson_type" | "course_template", id: string, isActive: boolean) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/learning-catalog", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id, isActive: !isActive }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося змінити статус."));
      setMessage(!isActive ? t("Запис активовано.") : t("Запис архівовано.")); await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка зміни статусу.")); }
    finally { setBusy(false); }
  }

  return <div className="schedule-page">
    <a className="back" href="/private-test/schedule">{t("← До графіка занять")}</a>
    <header className="schedule-heading">
      <span className="eyebrow">INSTRUCTOR PRO</span>
      <h1>{t("Навчальні програми")}</h1>
      <p>{t("Створюйте разові заняття та пакети навчальних одиниць. Призначення курсу учню відбувається під час роботи з учнем або створення заняття.")}</p>
    </header>
    {message && <p className="google-calendar-message" role="status">{message}</p>}
    {error && <p className="google-calendar-error" role="alert">{t(error)}</p>}
    <div className="schedule-card" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" className={`button ${mode === "one_off" ? "" : "secondary"}`} aria-pressed={mode === "one_off"} onClick={() => setMode("one_off")}>{t("Разове")}</button>
      <button type="button" className={`button ${mode === "course" ? "" : "secondary"}`} aria-pressed={mode === "course"} onClick={() => setMode("course")}>{t("Курс")}</button>
    </div>
    {mode === "one_off" && <section className="schedule-card">
      <div className="schedule-card-title"><div><h2>{t("Разові заняття")}</h2><p>{t("Разові заняття та базові формати практики.")}</p></div></div>
      <form onSubmit={event => { event.preventDefault(); void createItem("lesson_type"); }} style={{ display: "grid", gap: 10 }}>
        <label>{t("Назва")}<input required maxLength={160} value={typeName} onChange={event => setTypeName(event.target.value)} placeholder={t("Наприклад, Практичне заняття")} /></label>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
          <label>{t("Тривалість, хв")}<input type="number" min="1" max="1440" value={typeDuration} onChange={event => setTypeDuration(event.target.value)} /></label>
          <label>{t("Вартість, грн")}<input type="number" min="0" step="0.01" value={typePrice} onChange={event => setTypePrice(event.target.value)} placeholder="—" /></label>
          
        </div>
        <div><button className="button" type="submit" disabled={busy}>{t("Додати тип заняття")}</button></div>
      </form>
      <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
        {lessonTypes.map(item => <div key={item.id} style={{ padding: 10, border: "1px solid var(--border, #dfe3eb)", borderRadius: 10, display: "grid", gap: 8, opacity: item.isActive ? 1 : 0.65 }}>
          {editingItem?.kind === "lesson_type" && editingItem.id === item.id ? <>
            <label>{t("Назва")}<input value={editingItem.name} onChange={event => setEditingItem(current => current ? { ...current, name: event.target.value } : current)} /></label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8 }}>
              <label>{t("Тривалість, хв")}<input type="number" min="1" max="1440" value={editingItem.duration} onChange={event => setEditingItem(current => current ? { ...current, duration: event.target.value } : current)} /></label>
              <label>{t("Вартість")}<input type="number" min="0" step="0.01" value={editingItem.price} onChange={event => setEditingItem(current => current ? { ...current, price: event.target.value } : current)} /></label>

            </div>
            <div style={{ display: "flex", gap: 8 }}><button type="button" className="button" disabled={busy} onClick={() => void saveEdit()}>{t("Зберегти")}</button><button type="button" className="button secondary" onClick={() => setEditingItem(null)}>{t("Скасувати")}</button></div>
          </> : <>
            <div><strong>{item.name}</strong><div style={{ color: "var(--muted, #667085)", fontSize: 13 }}>{item.defaultDurationMinutes ? `${item.defaultDurationMinutes} ${t("хв")}` : ""}{item.priceAmount ? ` · ${item.priceAmount} ${item.currency}` : ""}{item.isActive ? "" : ` · ${t("Архів")}`}</div></div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="button" className="button secondary" disabled={busy} onClick={() => beginEdit("lesson_type", item)}>{t("Редагувати")}</button><button type="button" className="button secondary" disabled={busy} onClick={() => void toggleActive("lesson_type", item.id, item.isActive)}>{item.isActive ? t("В архів") : t("Відновити")}</button></div>
          </>}
        </div>)}
        {!loading && lessonTypes.length === 0 && <p className="google-calendar-muted">{t("Типів занять поки немає.")}</p>}
      </div>
    </section>}
    {mode === "course" && <section className="schedule-card">
      <div className="schedule-card-title"><div><h2>{t("Курси")}</h2><p>{t("Кількість задається навчальними одиницями по 60 хвилин.")}</p></div></div>
      <form onSubmit={event => { event.preventDefault(); void createItem("course_template"); }} style={{ display: "grid", gap: 10 }}>
        <label>{t("Назва курсу")}<input required maxLength={160} value={courseName} onChange={event => setCourseName(event.target.value)} placeholder={t("Наприклад, Базовий курс категорії A")} /></label>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
          <label>{t("Навчальних одиниць у курсі")}<select value={courseLength} onChange={event => setCourseLength(event.target.value)}><option value="5">5</option><option value="10">10</option><option value="15">15</option><option value="20">20</option></select></label>
          <label>{t("Тип заняття")}<select value={courseTypeId} onChange={event => setCourseTypeId(event.target.value)}><option value="">{t("Не прив’язувати")}</option>{lessonTypes.filter(item => item.isActive).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>{t("Вартість усього курсу, грн")}<input type="number" min="0" step="0.01" value={coursePrice} onChange={event => setCoursePrice(event.target.value)} placeholder="—" /></label>
        </div>
        <div><button className="button" type="submit" disabled={busy}>{t("Створити курс")}</button></div>
      </form>
      <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
        {templates.map(item => <div key={item.id} style={{ padding: 10, border: "1px solid var(--border, #dfe3eb)", borderRadius: 10, display: "grid", gap: 8, opacity: item.isActive ? 1 : 0.65 }}>
          {editingItem?.kind === "course_template" && editingItem.id === item.id ? <>
            <label>{t("Назва курсу")}<input value={editingItem.name} onChange={event => setEditingItem(current => current ? { ...current, name: event.target.value } : current)} /></label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8 }}>
              <label>{t("Навчальних одиниць")}<input type="number" min="1" max="100" value={editingItem.totalLessons} onChange={event => setEditingItem(current => current ? { ...current, totalLessons: event.target.value } : current)} /></label>
              <label>{t("Тип заняття")}<select value={editingItem.lessonTypeId} onChange={event => setEditingItem(current => current ? { ...current, lessonTypeId: event.target.value } : current)}><option value="">{t("Не прив’язувати")}</option>{lessonTypes.filter(type => type.isActive).map(type => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
              <label>{t("Вартість")}<input type="number" min="0" step="0.01" value={editingItem.price} onChange={event => setEditingItem(current => current ? { ...current, price: event.target.value } : current)} /></label>
            </div>
            <div style={{ display: "flex", gap: 8 }}><button type="button" className="button" disabled={busy} onClick={() => void saveEdit()}>{t("Зберегти")}</button><button type="button" className="button secondary" onClick={() => setEditingItem(null)}>{t("Скасувати")}</button></div>
          </> : <>
            <div><strong>{item.name}</strong><div style={{ color: "var(--muted, #667085)", fontSize: 13 }}>{item.totalLessons} {t("навчальних одиниць")}{item.priceAmount ? ` · ${item.priceAmount} ${item.currency}` : ""}{item.lessonTypeId ? ` · ${lessonTypes.find(type => type.id === item.lessonTypeId)?.name ?? ""}` : ""}{item.isActive ? "" : ` · ${t("Архів")}`}</div></div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="button" className="button secondary" disabled={busy} onClick={() => beginEdit("course_template", item)}>{t("Редагувати")}</button><button type="button" className="button secondary" disabled={busy} onClick={() => void toggleActive("course_template", item.id, item.isActive)}>{item.isActive ? t("В архів") : t("Відновити")}</button></div>
          </>}
        </div>)}
        {!loading && templates.length === 0 && <p className="google-calendar-muted">{t("Шаблонів курсів поки немає.")}</p>}
      </div>
    </section>}
  </div>;
}
