"use client";

import { useReducer, useState } from "react";
import { createInitialDemoCalendarState, demoCalendarReducer } from "@/demo/demo-calendar-reducer";
import { DemoCalendar } from "./demo-calendar";
import { DemoCoursesPanel } from "./demo-courses-panel";
import { DemoStudentsPanel } from "./demo-students-panel";
import styles from "./demo.module.css";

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

export function DemoWorkspace() {
  const [calendarState, dispatchCalendar] = useReducer(demoCalendarReducer, undefined, () => createInitialDemoCalendarState());
  const [panel, setPanel] = useState<Panel>("schedule");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [branch, setBranch] = useState(branches[0]);
  const [notice, setNotice] = useState("");
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [visibleRequests, setVisibleRequests] = useState(["request-1", "request-2"]);
  const [visibleChanges, setVisibleChanges] = useState(["change-1"]);
  const { title, description } = panelCopy[panel];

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
    <div className="instructor-app-shell">
      <aside onKeyDown={closeMenuOnEscape} className={`instructor-sidebar${mobileMenuOpen ? " is-open" : ""}`} aria-label="Бічна навігація">
        <div className="instructor-sidebar-brand" aria-label="Instructor Pro">
          <span className="instructor-app-brand-mark" aria-hidden="true">IP</span><span>Instructor <b>Pro</b></span>
        </div>
        <div className="instructor-sidebar-caption">ДЕМО ПРОСТІР</div>
        <nav className="instructor-sidebar-nav" aria-label="Основна навігація демо">
          {navigation.map(item => {
            const active = item.id === panel;
            return <button
              key={item.id}
              type="button"
              className={`instructor-sidebar-link${active ? " active" : ""}`}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                if (item.id === "schedule" || item.id === "students" || item.id === "courses") selectPanel(item.id);
                else { setNotice(`${item.label}: ця функція не входить до демоверсії.`); setMobileMenuOpen(false); }
              }}
            >
              <span className="instructor-sidebar-icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span>
            </button>;
          })}
        </nav>
        <div className="instructor-sidebar-bottom">
          <span>ДЕМО РЕЖИМ</span>
          <p className={styles.readOnlyNote}>Вигадані дані · зміни діють лише в поточному сеансі та скидаються після перезавантаження.</p>
          <button type="button" className="instructor-sidebar-setting" onClick={() => setNotice("Налаштування недоступні в демоверсії.")}>ⓘ <span>Про демоверсію</span></button>
        </div>
      </aside>

      {mobileMenuOpen && <button type="button" className="instructor-sidebar-backdrop" aria-label="Закрити навігацію" onClick={() => setMobileMenuOpen(false)} />}

      <header className="instructor-workspace-topbar" onKeyDown={closeMenuOnEscape}>
        <button type="button" className="instructor-mobile-menu-toggle" aria-label="Відкрити навігацію" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(open => !open)}>☰</button>
        <div className="instructor-topbar-context">
          <span>INSTRUCTOR PRO · ДЕМО</span>
          <strong>{title}</strong>
          <small>{description}</small>
        </div>
        <div className={styles.topbarActions}>
          <label className={styles.branchSelect}>
            <span>ФІЛІЯ</span>
            <select aria-label="Демонстраційна філія" value={branch} onChange={event => { setBranch(event.target.value); setNotice(`Обрано демофілію «${event.target.value}».`); }}>
              {branches.map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
          <button type="button" className={styles.topbarButton} aria-expanded={drawer === "requests"} onClick={() => { setDrawer(drawer === "requests" ? null : "requests"); setNotice(""); }}>Заявки <span>{visibleRequests.length}</span></button>
          <button type="button" className={styles.topbarButton} aria-expanded={drawer === "changes"} onClick={() => { setDrawer(drawer === "changes" ? null : "changes"); setNotice(""); }}>Зміни <span>{visibleChanges.length}</span></button>
          <span className="instructor-topbar-status"><span className="instructor-status-dot" /> Демо</span>
        </div>
      </header>

      <div className="instructor-app-main">
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {panel === "schedule" ? <DemoCalendar lessons={calendarState.lessons} students={calendarState.students} nextStudentId={calendarState.nextStudentId} dispatch={dispatchCalendar} /> : panel === "students" ? <DemoStudentsPanel students={calendarState.students} lessons={calendarState.lessons} /> : <DemoCoursesPanel lessons={calendarState.lessons} />}
      </div>

      {drawer && <>
        <button type="button" className={styles.drawerBackdrop} aria-label="Закрити панель" onClick={() => setDrawer(null)} />
        <aside className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby="demo-drawer-title" onKeyDown={closeMenuOnEscape}>
          <header className={styles.drawerHeader}>
            <div><h2 id="demo-drawer-title">{drawer === "requests" ? "Заявки на запис" : "Зміни в розкладі"}</h2><p>Приклади для демонстрації · дані локальні</p></div>
            <button type="button" className={styles.drawerClose} onClick={() => setDrawer(null)}>Закрити ×</button>
          </header>
          <div className={styles.drawerList}>
            {drawer === "requests" ? visibleRequests.map((id, index) => <article className={styles.drawerCard} key={id}>
              <strong>{index ? "Максим Бондар" : "Дарина Левченко"}</strong><span>Запит на пробне заняття · {index ? "завтра, 12:00" : "сьогодні, 15:30"}</span>
              <button type="button" className="button secondary" onClick={() => setVisibleRequests(current => current.filter(item => item !== id))}>Позначити переглянутою</button>
            </article>) : visibleChanges.map(id => <article className={styles.drawerCard} key={id}>
              <strong>Ірина Мельник</strong><span>Просить перенести заняття на четвер, 10:00</span>
              <button type="button" className="button secondary" onClick={() => setVisibleChanges(current => current.filter(item => item !== id))}>Приховати сповіщення</button>
            </article>)}
            {((drawer === "requests" && visibleRequests.length === 0) || (drawer === "changes" && visibleChanges.length === 0)) && <p className={styles.drawerEmpty}>Немає демонстраційних елементів.</p>}
          </div>
        </aside>
      </>}
    </div>
  );
}
