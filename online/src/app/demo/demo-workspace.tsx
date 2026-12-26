"use client";

import { useEffect, useReducer, useState } from "react";
import { createInitialDemoCalendarState, demoCalendarReducer } from "@/demo/demo-calendar-reducer";
import { DemoCalendar } from "./demo-calendar";
import { DemoCoursesPanel } from "./demo-courses-panel";
import { DemoStudentsPanel } from "./demo-students-panel";
import styles from "./demo.module.css";
import { localizeDemoText } from "@/demo/demo-data";

type Panel = "schedule" | "students" | "courses";
type Drawer = "requests" | "changes" | null;

const navigation: { id: Panel | "overview" | "booking" | "settings"; label: string; icon: string }[] = [
  { id: "overview", label: "Огляд", icon: "⌂" },
  { id: "schedule", label: "Розклад занять", icon: "▦" },
  { id: "students", label: "Учні", icon: "♙" },
  { id: "courses", label: "Навчальні програми", icon: "▤" },
  { id: "booking", label: "Онлайн-запис", icon: "↗" },
  { id: "settings", label: "Керування школою", icon: "⚙" },
];

const panelCopy: Record<Panel, { title: string; description: string }> = {
  schedule: { title: "Розклад занять", description: "Календар занять і робочий простір філій та інструкторів" },
  students: { title: "Учні", description: "Демонстраційні профілі, курси та прогрес навчання" },
  courses: { title: "Навчальні програми", description: "Курси й прогрес учнів на тестових даних" },
};

const branches = ["Центральна філія", "Північна філія", "Навчальний майданчик"];

export function DemoWorkspace({ locale = "uk", autoDemo = false }: { locale?: "uk" | "en"; autoDemo?: boolean }) {
  const [calendarState, dispatchCalendar] = useReducer(demoCalendarReducer, undefined, () => createInitialDemoCalendarState());
  const [panel, setPanel] = useState<Panel>("schedule");
  const [autoPlaying, setAutoPlaying] = useState(autoDemo);

  useEffect(() => {
    if (!autoDemo || !autoPlaying) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) {
      setAutoPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setPanel(current => current === "schedule" ? "students" : current === "students" ? "courses" : "schedule");
    }, 5_000);
    const stopForReducedMotion = () => {
      if (reducedMotion.matches) setAutoPlaying(false);
    };
    reducedMotion.addEventListener("change", stopForReducedMotion);
    return () => {
      window.clearInterval(timer);
      reducedMotion.removeEventListener("change", stopForReducedMotion);
    };
  }, [autoDemo, autoPlaying]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [branch, setBranch] = useState(branches[0]);
  const [notice, setNotice] = useState("");
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [visibleRequests, setVisibleRequests] = useState(["request-1", "request-2"]);
  const [visibleChanges, setVisibleChanges] = useState(["change-1"]);
  const en = locale === "en";
  const panelText = en ? { schedule: { title: "Lesson schedule", description: "Lesson calendar and workspace for branches and instructors" }, students: { title: "Students", description: "Sample profiles, courses and learning progress" }, courses: { title: "Training courses", description: "Courses and student progress using sample data" } } : panelCopy;
  const { title, description } = panelText[panel];
  const labels = en ? { overview: "Overview", schedule: "Lesson schedule", students: "Students", courses: "Training courses", booking: "Online booking", settings: "School management", demoSpace: "DEMO WORKSPACE", demoMode: "DEMO MODE", readOnly: "Fictional data · changes apply only to this session and reset after reload.", about: "About the demo", branch: "BRANCH", requests: "Requests", changes: "Changes", demo: "Demo", openNav: "Open navigation", closeNav: "Close navigation", closePanel: "Close panel", requestsTitle: "Booking requests", changesTitle: "Schedule changes", localData: "Examples for demonstration · local data", markViewed: "Mark as viewed", hideNotice: "Hide notification", empty: "No demo items.", notAvailable: "This feature is not included in the demo.", branchSelected: (name: string) => `Demo branch “${name}” selected.`, settingsUnavailable: "Settings are not available in the demo." } : { overview: "Огляд", schedule: "Розклад занять", students: "Учні", courses: "Навчальні програми", booking: "Онлайн-запис", settings: "Керування школою", demoSpace: "ДЕМО ПРОСТІР", demoMode: "ДЕМО РЕЖИМ", readOnly: "Вигадані дані · зміни діють лише в поточному сеансі та скидаються після перезавантаження.", about: "Про демоверсію", branch: "ФІЛІЯ", requests: "Заявки", changes: "Зміни", demo: "Демо", openNav: "Відкрити навігацію", closeNav: "Закрити навігацію", closePanel: "Закрити панель", requestsTitle: "Заявки на запис", changesTitle: "Зміни в розкладі", localData: "Приклади для демонстрації · дані локальні", markViewed: "Позначити переглянутою", hideNotice: "Приховати сповіщення", empty: "Немає демонстраційних елементів.", notAvailable: "Ця функція не входить до демоверсії.", branchSelected: (name: string) => `Обрано демофілію «${name}».`, settingsUnavailable: "Налаштування недоступні в демоверсії." };

  function selectPanel(next: Panel) {
    setPanel(next);
    setNotice("");
    setMobileMenuOpen(false);
    setDrawer(null);
  }

  function closeMenuOnEscape(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      setMobileMenuOpen(false);
      setDrawer(null);
    }
  }

  return (
    <div className="instructor-app-shell" onPointerDownCapture={() => setAutoPlaying(false)} onKeyDownCapture={() => setAutoPlaying(false)}>
      <aside onKeyDown={closeMenuOnEscape} className={`instructor-sidebar${mobileMenuOpen ? " is-open" : ""}`} aria-label={en ? "Sidebar navigation" : "Бічна навігація"}>
        <div className="instructor-sidebar-brand" aria-label="Instructor Pro">
          <span className="instructor-app-brand-mark" aria-hidden="true">IP</span><span>Instructor <b>Pro</b></span>
        </div>
        <div className="instructor-sidebar-caption">{labels.demoSpace}</div>
        <nav className="instructor-sidebar-nav" aria-label={en ? "Demo main navigation" : "Основна навігація демо"}>
          {navigation.map(item => {
            const active = item.id === panel;
            return <button
              key={item.id}
              type="button"
              className={`instructor-sidebar-link${active ? " active" : ""}`}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                if (item.id === "schedule" || item.id === "students" || item.id === "courses") selectPanel(item.id);
                else { setNotice(`${en ? ({ overview: labels.overview, schedule: labels.schedule, students: labels.students, courses: labels.courses, booking: labels.booking, settings: labels.settings }[item.id] ?? item.label) : item.label}: ${labels.notAvailable}`); setMobileMenuOpen(false); }
              }}
            >
              <span className="instructor-sidebar-icon" aria-hidden="true">{item.icon}</span><span>{en ? ({ overview: labels.overview, schedule: labels.schedule, students: labels.students, courses: labels.courses, booking: labels.booking, settings: labels.settings }[item.id] ?? item.label) : item.label}</span>
            </button>;
          })}
        </nav>
        <div className="instructor-sidebar-bottom">
          <span>{labels.demoMode}</span>
          <p className={styles.readOnlyNote}>{labels.readOnly}</p>
          <button type="button" className="instructor-sidebar-setting" onClick={() => setNotice(labels.settingsUnavailable)}>ⓘ <span>{labels.about}</span></button>
        </div>
      </aside>

      {mobileMenuOpen && <button type="button" className="instructor-sidebar-backdrop" aria-label={labels.closeNav} onClick={() => setMobileMenuOpen(false)} />}

      <header className="instructor-workspace-topbar" onKeyDown={closeMenuOnEscape}>
        <button type="button" className="instructor-mobile-menu-toggle" aria-label={mobileMenuOpen ? labels.closeNav : labels.openNav} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(open => !open)}>{mobileMenuOpen ? "×" : "☰"}</button>
        <div className="instructor-topbar-context">
          <span>INSTRUCTOR PRO · {en ? "DEMO" : "ДЕМО"}</span>
          <strong>{title}</strong>
          <small>{description}</small>
        </div>
        <div className={styles.topbarActions}>
          <a className={[styles.topbarButton, styles.topbarLocale].join(" ")} href={en ? "/demo" : "/en/demo"} lang={en ? "uk" : "en"}>{en ? "UA" : "EN"}</a>
          <label className={styles.branchSelect}>
            <span>{labels.branch}</span>
            <select aria-label={en ? "Demo branch" : "Демонстраційна філія"} value={localizeDemoText(branch, locale)} onChange={event => { setBranch(branches.find(name => localizeDemoText(name, locale) === event.target.value) ?? event.target.value); setNotice(labels.branchSelected(event.target.value)); }}>
              {branches.map(name => <option key={name}>{localizeDemoText(name, locale)}</option>)}
            </select>
          </label>
          <button type="button" className={styles.topbarButton} aria-expanded={drawer === "requests"} onClick={() => { setDrawer(drawer === "requests" ? null : "requests"); setNotice(""); }}>{labels.requests} <span>{visibleRequests.length}</span></button>
          <button type="button" className={styles.topbarButton} aria-expanded={drawer === "changes"} onClick={() => { setDrawer(drawer === "changes" ? null : "changes"); setNotice(""); }}>{labels.changes} <span>{visibleChanges.length}</span></button>
          <span className="instructor-topbar-status"><span className="instructor-status-dot" /> {labels.demo}</span>
        </div>
      </header>

      <div className="instructor-app-main">
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {panel === "schedule" ? <DemoCalendar lessons={calendarState.lessons} students={calendarState.students} nextStudentId={calendarState.nextStudentId} dispatch={dispatchCalendar} locale={locale} /> : panel === "students" ? <DemoStudentsPanel students={calendarState.students} lessons={calendarState.lessons} locale={locale} /> : <DemoCoursesPanel lessons={calendarState.lessons} locale={locale} />}
      </div>

      {drawer && <>
        <button type="button" className={styles.drawerBackdrop} aria-label={labels.closePanel} onClick={() => setDrawer(null)} />
        <aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="demo-drawer-title" onKeyDown={closeMenuOnEscape}>
          <header className={styles.drawerHeader}>
            <div><h2 id="demo-drawer-title">{drawer === "requests" ? labels.requestsTitle : labels.changesTitle}</h2><p>{labels.localData}</p></div>
            <button type="button" className={styles.drawerClose} onClick={() => setDrawer(null)}>{labels.closePanel} ×</button>
          </header>
          <div className={styles.drawerList}>
            {drawer === "requests" ? visibleRequests.map((id, index) => <article className={styles.drawerCard} key={id}>
              <strong>{index ? (en ? "Maksym Bondar" : "Максим Бондар") : (en ? "Daryna Levchenko" : "Дарина Левченко")}</strong><span>{en ? `Trial lesson request · ${index ? "tomorrow, 12:00 PM" : "today, 3:30 PM"}` : `Запит на пробне заняття · ${index ? "завтра, 12:00" : "сьогодні, 15:30"}`}</span>
              <button type="button" className="button secondary" onClick={() => setVisibleRequests(current => current.filter(item => item !== id))}>{labels.markViewed}</button>
            </article>) : visibleChanges.map(id => <article className={styles.drawerCard} key={id}>
              <strong>{en ? "Iryna Melnyk" : "Ірина Мельник"}</strong><span>{en ? "Requests to reschedule the lesson to Thursday, 10:00 AM" : "Просить перенести заняття на четвер, 10:00"}</span>
              <button type="button" className="button secondary" onClick={() => setVisibleChanges(current => current.filter(item => item !== id))}>{labels.hideNotice}</button>
            </article>)}
            {((drawer === "requests" && visibleRequests.length === 0) || (drawer === "changes" && visibleChanges.length === 0)) && <p className={styles.drawerEmpty}>{labels.empty}</p>}
          </div>
        </aside>
      </>}
    </div>
  );
}
