"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePreferences } from "../../preferences-provider";

type LessonType = {
  id: string; name: string; description: string | null; defaultDurationMinutes: number;
  priceAmount: string | null; currency: string; courseLength: number | null; isActive: boolean; schoolIds: string[];
};
type School = { id: string; name: string; color: string };
type CourseTemplate = {
  id: string; name: string; totalLessons: number; durationMinutes: number; lessonTypeId: string | null;
  description: string | null; priceAmount: string | null; currency: string; isActive: boolean; schoolIds: string[];
};

export function LearningCatalog() {
  const { t } = usePreferences();
  const [lessonTypes, setLessonTypes] = useState<LessonType[]>([]);
  const [templates, setTemplates] = useState<CourseTemplate[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [mode, setMode] = useState<"one_off" | "course">("one_off");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [typeName, setTypeName] = useState("");
  const [typeDuration, setTypeDuration] = useState("60");
  const [typePrice, setTypePrice] = useState("");
  const [courseName, setCourseName] = useState("");
  const [courseLessonTypeId, setCourseLessonTypeId] = useState("");
  const [courseLength, setCourseLength] = useState("10");
  const [courseDuration, setCourseDuration] = useState("60");
  const [coursePrice, setCoursePrice] = useState("");
  const [editingItem, setEditingItem] = useState<{ kind: "lesson_type" | "course_template"; id: string; name: string; description: string; duration: string; price: string; courseLength: string; totalLessons: string; lessonTypeId: string; courseDuration: string } | null>(null);

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/private/learning-catalog", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося завантажити навчальні програми."));
      setLessonTypes(data.lessonTypes ?? []);
      setCourseLessonTypeId(current => current || (data.lessonTypes ?? []).find((item: LessonType) => item.isActive)?.id || "");
      setTemplates(data.courseTemplates ?? []);
      setSchools(data.schools ?? []);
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
        : { kind, name, lessonTypeId: courseLessonTypeId || null, totalLessons: Number(courseLength), durationMinutes: Number(courseDuration), priceAmount: coursePrice || null };
      const response = await fetch("/api/private/learning-catalog", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося зберегти."));
      if (kind === "lesson_type") setTypeName("");
      else { setCourseName(""); setCourseLessonTypeId(""); setCourseDuration("60"); }
      setMessage(kind === "lesson_type" ? t("Разове заняття створено.") : t("Курс створено."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка збереження.")); }
    finally { setBusy(false); }
  }

  function beginEdit(kind: "lesson_type" | "course_template", item: LessonType | CourseTemplate) {
    const isType = kind === "lesson_type";
    setEditingItem({
      kind, id: item.id, name: item.name, description: item.description ?? "",
      duration: isType ? String((item as LessonType).defaultDurationMinutes ?? 60) : "",
      price: item.priceAmount ?? "",
      courseLength: "",
      totalLessons: isType ? "" : String((item as CourseTemplate).totalLessons),
      lessonTypeId: isType ? "" : ((item as CourseTemplate).lessonTypeId ?? ""),
      courseDuration: isType ? "60" : String((item as CourseTemplate).durationMinutes ?? 60),
    });
  }

  async function saveEdit() {
    if (!editingItem || !editingItem.name.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const body = editingItem.kind === "lesson_type"
        ? { kind: editingItem.kind, id: editingItem.id, name: editingItem.name, description: editingItem.description, defaultDurationMinutes: editingItem.duration || null, priceAmount: editingItem.price || null }
        : { kind: editingItem.kind, id: editingItem.id, name: editingItem.name, description: editingItem.description, lessonTypeId: editingItem.lessonTypeId || null, totalLessons: Number(editingItem.totalLessons), durationMinutes: Number(editingItem.courseDuration), priceAmount: editingItem.price || null };
      const response = await fetch("/api/private/learning-catalog", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося оновити запис."));
      setEditingItem(null); setMessage(t("Зміни збережено.")); await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка оновлення.")); }
    finally { setBusy(false); }
  }

  async function convertItem(kind: "lesson_type" | "course_template", id: string) {
    const targetKind = kind === "lesson_type" ? "course_template" : "lesson_type";
    const answer = window.prompt(
      targetKind === "course_template"
        ? t("На скільки навчальних одиниць (по 60 хв) перетворити цей запис? Введіть число від 1 до 100.")
        : t("Яка тривалість разового заняття у хвилинах?"),
      targetKind === "course_template" ? "10" : "60",
    );
    if (answer === null) return;
    const value = Number(answer);
    if (!Number.isInteger(value) || value < 1 || value > (targetKind === "course_template" ? 100 : 1440)) {
      setError(targetKind === "course_template" ? t("Вкажіть ціле число від 1 до 100.") : t("Вкажіть цілу тривалість від 1 до 1440 хв."));
      return;
    }
    const confirmed = window.confirm(
      targetKind === "course_template"
        ? t("Буде створено курс із цією назвою, а разове заняття переміщено в архів. Історія проведених занять залишиться без змін. Продовжити?")
        : t("Буде створено разове заняття з цією назвою, а курс переміщено в архів. Історія учнів і призначених курсів залишиться без змін. Продовжити?"),
    );
    if (!confirmed) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/private/learning-catalog", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "convert", id, targetKind,
          ...(targetKind === "course_template" ? { totalLessons: value } : { defaultDurationMinutes: value }),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося змінити тип запису."));
      setMessage(targetKind === "course_template" ? t("Разове заняття перетворено на курс. Старий запис в архіві.") : t("Курс перетворено на разове заняття. Старий запис в архіві."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка перетворення.")); }
    finally { setBusy(false); }
  }

  async function toggleSchoolAvailability(kind: "lesson_type" | "course_template", item: LessonType | CourseTemplate, schoolId: string) {
    const currentSchoolIds = item.schoolIds ?? [];
    const schoolIds = currentSchoolIds.includes(schoolId)
      ? currentSchoolIds.filter(id => id !== schoolId)
      : [...currentSchoolIds, schoolId];
    setBusy(true); setError(""); setMessage("");
    try {
      const body = kind === "lesson_type"
        ? {
            kind, id: item.id, name: item.name, description: item.description ?? "",
            defaultDurationMinutes: (item as LessonType).defaultDurationMinutes,
            priceAmount: item.priceAmount, currency: item.currency,
            courseLength: (item as LessonType).courseLength, schoolIds,
          }
        : {
            kind, id: item.id, name: item.name, description: item.description ?? "",
            totalLessons: (item as CourseTemplate).totalLessons,
            durationMinutes: (item as CourseTemplate).durationMinutes,
            lessonTypeId: (item as CourseTemplate).lessonTypeId,
            priceAmount: item.priceAmount, currency: item.currency, schoolIds,
          };
      const response = await fetch("/api/private/learning-catalog", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("Не вдалося змінити доступність."));
      setMessage(t("Доступність для шкіл оновлено."));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : t("Помилка зміни доступності.")); }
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

  return <div className="schedule-page learning-page">
    <div className="learning-screen-counts learning-screen-counts-compact"><div><strong>{lessonTypes.filter(item => item.isActive).length}</strong><span>{t("разових форматів")}</span></div><div><strong>{templates.filter(item => item.isActive).length}</strong><span>{t("активних курсів")}</span></div></div>
    {message && <p className="google-calendar-message" role="status">{message}</p>}
    {error && <p className="google-calendar-error" role="alert">{t(error)}</p>}
    <div className="schedule-card learning-mode-switch learning-mode-tabs">
      <button type="button" className={`button ${mode === "one_off" ? "" : "secondary"}`} aria-pressed={mode === "one_off"} onClick={() => setMode("one_off")}>{t("Разове")}</button>
      <button type="button" className={`button ${mode === "course" ? "" : "secondary"}`} aria-pressed={mode === "course"} onClick={() => setMode("course")}>{t("Курс")}</button>
    </div>
    {mode === "one_off" && <section className="schedule-card">
      <div className="schedule-card-title"><div><h2>{t("Разові заняття")}</h2><p>{t("Разові заняття та базові формати практики.")}</p></div></div>
      <div className="learning-catalog-columns"><div className="learning-create-panel">
      <form className="learning-form" onSubmit={event => { event.preventDefault(); void createItem("lesson_type"); }}>
        <label>{t("Назва")}<input required maxLength={160} value={typeName} onChange={event => setTypeName(event.target.value)} placeholder={t("Наприклад, Практичне заняття")} /></label>
        <div className="learning-form-grid">
          <label>{t("Тривалість, хв")}<input type="number" min="1" max="1440" required value={typeDuration} onChange={event => setTypeDuration(event.target.value)} /></label>
          <label>{t("Вартість, грн")}<input type="number" min="0" step="0.01" value={typePrice} onChange={event => setTypePrice(event.target.value)} placeholder="—" /></label>
          
        </div>
        <div><button className="button" type="submit" disabled={busy}>{t("Додати разове заняття")}</button></div>
      </form>
      </div><div className="learning-existing-panel"><h3>{t("Створені разові заняття")}</h3><div className="learning-catalog-list">
        {lessonTypes.map(item => <div key={item.id} className={`learning-catalog-entry learning-program-card${item.isActive ? "" : " is-archived"}`}>
          {editingItem?.kind === "lesson_type" && editingItem.id === item.id ? <>
            <label>{t("Назва")}<input value={editingItem.name} onChange={event => setEditingItem(current => current ? { ...current, name: event.target.value } : current)} /></label>
            <div className="learning-form-grid compact">
              <label>{t("Тривалість, хв")}<input type="number" min="1" max="1440" required value={editingItem.duration} onChange={event => setEditingItem(current => current ? { ...current, duration: event.target.value } : current)} /></label>
              <label>{t("Вартість")}<input type="number" min="0" step="0.01" value={editingItem.price} onChange={event => setEditingItem(current => current ? { ...current, price: event.target.value } : current)} /></label>

            </div>
            <div className="learning-edit-actions"><button type="button" className="button" disabled={busy} onClick={() => void saveEdit()}>{t("Зберегти")}</button><button type="button" className="button secondary" onClick={() => setEditingItem(null)}>{t("Скасувати")}</button></div>
          </> : <>
            <div><strong>{item.name}</strong><div style={{ color: "var(--muted, #667085)", fontSize: 13 }}>{item.defaultDurationMinutes ? `${item.defaultDurationMinutes} ${t("хв")}` : ""}{item.priceAmount ? ` · ${item.priceAmount} ${item.currency}` : ""}{item.isActive ? "" : ` · ${t("Архів")}`}</div></div>
            <div className="learning-entry-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => beginEdit("lesson_type", item)}>{t("Редагувати")}</button>{item.isActive && <button type="button" className="button secondary" disabled={busy} onClick={() => void convertItem("lesson_type", item.id)}>{t("Змінити на курс")}</button>}<button type="button" className="button secondary" disabled={busy} onClick={() => void toggleActive("lesson_type", item.id, item.isActive)}>{item.isActive ? t("В архів") : t("Відновити")}</button></div>
            <div style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:10,fontSize:12}}>
              <strong>{t("Доступно у школах")}:</strong>
              {schools.map(school => <label key={school.id} style={{display:"inline-flex",alignItems:"center",gap:5}}>
                <input type="checkbox" checked={(item.schoolIds ?? []).includes(school.id)} disabled={busy} onChange={() => void toggleSchoolAvailability("lesson_type", item, school.id)} />
                <span>{school.name}</span>
              </label>)}
              {schools.length === 0 && <span>{t("Спочатку створіть школу.")}</span>}
            </div>
          </>}
        </div>)}
        {!loading && lessonTypes.length === 0 && <p className="google-calendar-muted">{t("Разових занять поки немає.")}</p>}
      </div></div></div>
    </section>}
    {mode === "course" && <section className="schedule-card">
      <div className="schedule-card-title"><div><h2>{t("Курси")}</h2><p>{t("Кожен курс має власну тривалість одного заняття.")}</p></div></div>
      <div className="learning-catalog-columns"><div className="learning-create-panel">
      <form className="learning-form" onSubmit={event => { event.preventDefault(); void createItem("course_template"); }}>
        <label>{t("Назва курсу")}<input required maxLength={160} value={courseName} onChange={event => setCourseName(event.target.value)} placeholder={t("Наприклад, Базовий курс категорії A")} /></label>
        <label>{t("Пов’язаний тип разового заняття (необов’язково)")}<select value={courseLessonTypeId} onChange={event => setCourseLessonTypeId(event.target.value)}><option value="">{t("Без прив’язки")}</option>{lessonTypes.filter(item => item.isActive).map(item => <option key={item.id} value={item.id}>{item.name} · {item.defaultDurationMinutes} {t("хв")}</option>)}</select></label>
        <div className="learning-form-grid">
          <label>{t("Тривалість одного заняття, хв")}<input type="number" min="1" max="1440" required value={courseDuration} onChange={event => setCourseDuration(event.target.value)} /></label>
          <label>{t("Навчальних одиниць у курсі")}<select value={courseLength} onChange={event => setCourseLength(event.target.value)}><option value="5">5</option><option value="10">10</option><option value="15">15</option><option value="20">20</option></select></label>
          <label>{t("Вартість усього курсу, грн")}<input type="number" min="0" step="0.01" value={coursePrice} onChange={event => setCoursePrice(event.target.value)} placeholder="—" /></label>
        </div>
        <div><button className="button" type="submit" disabled={busy}>{t("Створити курс")}</button></div>
      </form>
      </div><div className="learning-existing-panel"><h3>{t("Створені курси")}</h3><div className="learning-catalog-list">
        {templates.map(item => <div key={item.id} className={`learning-catalog-entry${item.isActive ? "" : " is-archived"}`}>
          {editingItem?.kind === "course_template" && editingItem.id === item.id ? <>
            <label>{t("Назва курсу")}<input value={editingItem.name} onChange={event => setEditingItem(current => current ? { ...current, name: event.target.value } : current)} /></label>
            <label>{t("Пов’язаний тип разового заняття (необов’язково)")}<select value={editingItem.lessonTypeId} onChange={event => setEditingItem(current => current ? { ...current, lessonTypeId: event.target.value } : current)}><option value="">{t("Без прив’язки")}</option>{lessonTypes.filter(type => type.isActive).map(type => <option key={type.id} value={type.id}>{type.name} · {type.defaultDurationMinutes} {t("хв")}</option>)}</select></label>
            <div className="learning-form-grid compact">
              <label>{t("Тривалість одного заняття, хв")}<input type="number" min="1" max="1440" required value={editingItem.courseDuration} onChange={event => setEditingItem(current => current ? { ...current, courseDuration: event.target.value } : current)} /></label>
              <label>{t("Навчальних одиниць")}<input type="number" min="1" max="100" value={editingItem.totalLessons} onChange={event => setEditingItem(current => current ? { ...current, totalLessons: event.target.value } : current)} /></label>
              <label>{t("Вартість")}<input type="number" min="0" step="0.01" value={editingItem.price} onChange={event => setEditingItem(current => current ? { ...current, price: event.target.value } : current)} /></label>
            </div>
            <div className="learning-edit-actions"><button type="button" className="button" disabled={busy} onClick={() => void saveEdit()}>{t("Зберегти")}</button><button type="button" className="button secondary" onClick={() => setEditingItem(null)}>{t("Скасувати")}</button></div>
          </> : <>
            <div><strong>{item.name}</strong><div style={{ color: "var(--muted, #667085)", fontSize: 13 }}>{item.totalLessons} {t("занять")} × {item.durationMinutes} {t("хв")}{item.priceAmount ? ` · ${item.priceAmount} ${item.currency}` : ""}{item.isActive ? "" : ` · ${t("Архів")}`}</div></div>
            <div className="learning-entry-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => beginEdit("course_template", item)}>{t("Редагувати")}</button>{item.isActive && <button type="button" className="button secondary" disabled={busy} onClick={() => void convertItem("course_template", item.id)}>{t("Змінити на разове")}</button>}<button type="button" className="button secondary" disabled={busy} onClick={() => void toggleActive("course_template", item.id, item.isActive)}>{item.isActive ? t("В архів") : t("Відновити")}</button></div>
            <div style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:10,fontSize:12}}>
              <strong>{t("Доступно у школах")}:</strong>
              {schools.map(school => <label key={school.id} style={{display:"inline-flex",alignItems:"center",gap:5}}>
                <input type="checkbox" checked={(item.schoolIds ?? []).includes(school.id)} disabled={busy} onChange={() => void toggleSchoolAvailability("course_template", item, school.id)} />
                <span>{school.name}</span>
              </label>)}
              {schools.length === 0 && <span>{t("Спочатку створіть школу.")}</span>}
            </div>
          </>}
        </div>)}
        {!loading && templates.length === 0 && <p className="google-calendar-muted">{t("Шаблонів курсів поки немає.")}</p>}
      </div></div></div>
    </section>}
  </div>;
}
