"use client";

import "./booking-settings/booking-settings.css";

import { useEffect, useMemo, useState } from "react";

type ToggleItem = { id: string; name: string; active: boolean; public: boolean };
type InstructorItem = ToggleItem & { publicName: string | null; publicInstagram: string | null };
type Data = {
  settings: { name: string; slug: string | null; pagePublished: boolean; enabled: boolean; bookingHeaderEnabled: boolean; bookingInlineEnabled: boolean; description: string | null; phone: string | null; contactName: string | null; instagram: string | null; privacyPolicyUrl: string | null; accentColor: string; theme: "system" | "light" | "dark" };
  lessons: ToggleItem[]; courses: ToggleItem[]; instructors: InstructorItem[];
};

export function SchoolSiteSettings() {
  const [data, setData] = useState<Data | null>(null);
  const [slug, setSlug] = useState("");
  const [pagePublished, setPagePublished] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [bookingHeaderEnabled, setBookingHeaderEnabled] = useState(false);
  const [bookingInlineEnabled, setBookingInlineEnabled] = useState(false);
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [contactName, setContactName] = useState("");
  const [instagram, setInstagram] = useState("");
  const [privacy, setPrivacy] = useState("");
  const [accentColor, setAccentColor] = useState("#2563eb");
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system");
  const [lessons, setLessons] = useState<ToggleItem[]>([]);
  const [courses, setCourses] = useState<ToggleItem[]>([]);
  const [instructors, setInstructors] = useState<InstructorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/private/booking-settings").then(async r => {
      const json = await r.json();
      if (!r.ok) throw new Error(json.error || "Не вдалося завантажити налаштування.");
      const d = json as Data;
      setData(d); setSlug(d.settings.slug ?? ""); setPagePublished(d.settings.pagePublished); setEnabled(d.settings.enabled); setBookingHeaderEnabled(d.settings.bookingHeaderEnabled); setBookingInlineEnabled(d.settings.bookingInlineEnabled);
      setDescription(d.settings.description ?? ""); setPhone(d.settings.phone ?? "");
      setContactName(d.settings.contactName ?? "");
      setInstagram(d.settings.instagram ?? ""); setPrivacy(d.settings.privacyPolicyUrl ?? "");
      setAccentColor(d.settings.accentColor); setTheme(d.settings.theme);
      setLessons(d.lessons); setCourses(d.courses); setInstructors(d.instructors);
      setShowEditor(Boolean(d.settings.slug));
    }).catch(e => setError(e instanceof Error ? e.message : "Помилка завантаження.")).finally(() => setLoading(false));
  }, []);

  const publicUrl = useMemo(() => slug ? `${typeof window === "undefined" ? "https://motoinstructor.app" : window.location.origin}/school/${slug}` : "", [slug]);
  function toggle(list: ToggleItem[], setter: (items: ToggleItem[]) => void, id: string) {
    setter(list.map(item => item.id === id ? { ...item, public: !item.public } : item));
  }
  async function save() {
    setSaving(true); setError(""); setSaved(false);
    try {
      const response = await fetch("/api/private/booking-settings", { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, pagePublished, enabled, bookingHeaderEnabled, bookingInlineEnabled, description, phone, contactName, instagram, privacyPolicyUrl: privacy, accentColor, theme, lessons, courses, instructors }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Не вдалося зберегти налаштування.");
      setSaved(true);
      setData(current => current ? { ...current, settings: { ...current.settings, slug } } : current);
    } catch (e) { setError(e instanceof Error ? e.message : "Помилка збереження."); }
    finally { setSaving(false); }
  }
  if (loading) return <div className="shell"><p>Завантажуємо налаштування…</p></div>;
  if (!data) return <div className="shell"><section className="panel"><p role="alert">{error || "Немає доступу."}</p></section></div>;

  function updateInstructor(id: string, patch: Partial<InstructorItem>) {
    setInstructors(items => items.map(item => item.id === id ? { ...item, ...patch } : item));
  }

  const renderList = (title: string, hint: string, items: ToggleItem[], setter: (items: ToggleItem[]) => void) => <section className="panel">
    <h2>{title}</h2><p>{hint}</p>
    {items.length ? items.map(item => <label key={item.id} className="booking-setting-row">
      <span><strong>{item.name}</strong>{!item.active && <small>Неактивне — не показується відвідувачам</small>}</span>
      <input type="checkbox" checked={item.public} disabled={!item.active} onChange={() => toggle(items, setter, item.id)} />
    </label>) : <p>Поки немає жодного запису.</p>}
  </section>;

  return <div className="shell narrow booking-settings-page">
    {!showEditor ? <section className="panel">
      <span className="eyebrow">САЙТ МОТОШКОЛИ</span>
      <h1>Створіть сайт своєї мотошколи</h1>
      <p>Отримайте публічну сторінку з інформацією про школу та можливістю підключити онлайн-запис. Сторінка автоматично використовує дані, які вже є у вашому робочому просторі.</p>
      <button className="button" type="button" onClick={() => setShowEditor(true)}>Створити сайт</button>
    </section> : <>
    <section className="panel">
      <span className="eyebrow">ПУБЛІЧНА СТОРІНКА</span><h1>Сайт мотошколи</h1>
      <p>Лаконічна сторінка школи з основною інформацією, адресами та навчальними програмами. Публікація сторінки не вимагає підключення онлайн-запису.</p>
      <label className="field-label" htmlFor="booking-slug">Адреса сторінки</label>
      <div className="booking-slug-field"><span>motoinstructor.app/school/</span><input id="booking-slug" className="field-control" value={slug} onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} placeholder="nazva-motoshkoly" maxLength={60} /></div>
      {pagePublished && publicUrl && <p><a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a></p>}
      <label className="field-label" htmlFor="booking-description">Опис мотошколи</label><textarea id="booking-description" className="field-control" value={description} onChange={e => setDescription(e.target.value)} rows={3} maxLength={2000} />
      <div className="booking-settings-grid">
        <label><span className="field-label">Телефон для учнів</span><input className="field-control" value={phone} onChange={e => setPhone(e.target.value)} maxLength={32} /></label>
        <label><span className="field-label">Контактна особа (ім’я та прізвище)</span><input className="field-control" value={contactName} onChange={e => setContactName(e.target.value)} placeholder="Микола Степаненко" maxLength={120} /></label>
        <label><span className="field-label">Профіль Instagram</span><input className="field-control" value={instagram} onChange={e => setInstagram(e.target.value)} placeholder="@назва_профілю або https://instagram.com/..." maxLength={255} /></label>
      </div>
      <label className="field-label" htmlFor="booking-privacy">Політика конфіденційності (обов’язково для онлайн-запису)</label>
      <input id="booking-privacy" className="field-control" type="url" placeholder="https://" value={privacy} onChange={e => setPrivacy(e.target.value)} />
      <div className="booking-settings-grid">
        <label><span className="field-label">Колір акценту</span><input className="field-control" type="color" value={accentColor} onChange={e => setAccentColor(e.target.value)} /></label>
        <label><span className="field-label">Тема сайту та віджета</span><select className="field-control" value={theme} onChange={e => setTheme(e.target.value as typeof theme)}><option value="system">Системна (за налаштуваннями пристрою)</option><option value="light">Світла</option><option value="dark">Темна</option></select></label>
      </div>
      <label className="booking-publish-toggle"><input type="checkbox" checked={pagePublished} onChange={e => setPagePublished(e.target.checked)} /><span><strong>Опублікувати сторінку школи</strong><small>Сторінка буде доступна за посиланням та для пошукової індексації.</small></span></label>
      <label className="booking-publish-toggle"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /><span><strong>Увімкнути онлайн-запис</strong><small>Дозволяє приймати заявки через сторінку школи та зовнішній віджет.</small></span></label>
      <label className="booking-publish-toggle"><input type="checkbox" checked={bookingHeaderEnabled} onChange={e => setBookingHeaderEnabled(e.target.checked)} /><span><strong>Кнопка «Записатися» у шапці сайту</strong><small>Окремо керує кнопкою у верхній навігації та першому екрані сторінки.</small></span></label>
      <label className="booking-publish-toggle"><input type="checkbox" checked={bookingInlineEnabled} onChange={e => setBookingInlineEnabled(e.target.checked)} /><span><strong>Віджет онлайн-запису в тілі сторінки</strong><small>Окремо показує форму запису як секцію сторінки. Можна увімкнути разом із кнопкою в шапці.</small></span></label>
    </section>
    {renderList("Разові заняття", "Виберіть послуги, які будуть доступні у формі запису.", lessons, setLessons)}
    {renderList("Навчальні курси", "Курс створює заявку на перше заняття курсу.", courses, setCourses)}
    {enabled && !instructors.some(item => item.active && item.public) && <section className="booking-settings-warning" role="alert">
      <strong>Онлайн-запис увімкнений, але інструкторів не вибрано.</strong>
      <span>Позначте хоча б одного активного інструктора в цьому списку та збережіть налаштування. Інакше відвідувачі не побачать доступних дат і часу.</span>
    </section>}
    <section className="panel">
      <h2>Інструктори</h2>
      <p>Позначте активних інструкторів, яких можна показувати на сторінці та залучати до онлайн-запису. Для публікації профілю вкажіть публічне ім’я; службові контакти не показуються.</p>
      {instructors.length ? instructors.map(item => <div key={item.id} className="booking-setting-row" style={{ display: "block", paddingBlock: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
          <span><strong>{item.name}</strong>{!item.active && <small>Неактивний — не показується відвідувачам</small>}</span>
          <label><input type="checkbox" checked={item.public} disabled={!item.active} onChange={e => updateInstructor(item.id, { public: e.target.checked })} /> Доступний для публікації та запису</label>
        </div>
        <div className="booking-settings-grid" style={{ marginTop: "0.75rem" }}>
          <label><span className="field-label">Публічне ім’я</span><input className="field-control" value={item.publicName ?? ""} onChange={e => updateInstructor(item.id, { publicName: e.target.value })} placeholder="Ім’я та прізвище" maxLength={120} /></label>
          <label><span className="field-label">Instagram інструктора</span><input className="field-control" value={item.publicInstagram ?? ""} onChange={e => updateInstructor(item.id, { publicInstagram: e.target.value })} placeholder="@username або https://instagram.com/..." maxLength={255} /></label>
        </div>
      </div>) : <p>Поки немає жодного інструктора.</p>}
    </section>
    {error && <p role="alert" className="form-error">{error}</p>}
    {saved && <p role="status">Налаштування збережено.</p>}
    <button className="button" type="button" onClick={save} disabled={saving}>{saving ? "Зберігаємо…" : "Зберегти налаштування"}</button>
    {(pagePublished || enabled) && slug && <section className="panel"><h2>Публічні посилання</h2>{pagePublished && <><p>Сторінка школи:</p><a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a></>}{enabled && <><p>Віджет для вбудовування на сайт:</p><code>{`<iframe src="${typeof window === "undefined" ? "https://motoinstructor.app" : window.location.origin}/embed/${slug}" width="100%" height="760" title="Онлайн-запис"></iframe>`}</code></>}</section>}
    </>}
  </div>;
}
