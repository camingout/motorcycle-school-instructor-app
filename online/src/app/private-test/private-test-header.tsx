"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";
import { useNotificationSound } from "./notification-sound-provider";

const managementLinks = [
  { href: "/workspace", path: "/workspace", labelUk: "Огляд", labelEn: "Overview", icon: "⌂" },
  { href: "/workspace/schedule#lessons-calendar-title", path: "/workspace/schedule", labelUk: "Розклад занять", labelEn: "Schedule", icon: "▦" },
  { href: "/workspace/students", path: "/workspace/students", labelUk: "Учні", labelEn: "Students", icon: "♙" },
  { href: "/workspace/learning", path: "/workspace/learning", labelUk: "Навчальні програми", labelEn: "Programs", icon: "▤" },
  { href: "/workspace/booking-settings", path: "/workspace/booking-settings", labelUk: "Публічна сторінка", labelEn: "Public page", icon: "↗" },
];

export function PrivateTestHeader({ showOrganizations = false, canManageLearning = false, hasMultipleOrganizations = false, hasPersonalWorkspace = false }: { showOrganizations?: boolean; canManageLearning?: boolean; hasMultipleOrganizations?: boolean; hasPersonalWorkspace?: boolean }) {
  const pathname = usePathname();
  const pageCopy = (() => {
    const pages = [
      { path: "/workspace/schedule", uk: "Розклад занять", en: "Lesson schedule", descriptionUk: "Календар занять і робочий час філій та інструкторів", descriptionEn: "Lessons calendar and branch and instructor working hours" },
      { path: "/workspace/students", uk: "Учні", en: "Students", descriptionUk: "Контакти, курси, оплата та історія занять", descriptionEn: "Contacts, courses, payments and lesson history" },
      { path: "/workspace/learning", uk: "Навчальні програми", en: "Learning programs", descriptionUk: "Формати занять і навчальні курси", descriptionEn: "Lesson formats and training courses" },
      { path: "/workspace/booking-settings", uk: "Публічна сторінка", en: "Public page", descriptionUk: "Публічна інформація про мотошколу та онлайн-запис", descriptionEn: "Public school information and online booking" },
      { path: "/workspace/organizations", uk: "Керування школою", en: "School management", descriptionUk: "Філії, команда та налаштування мотошколи", descriptionEn: "Branches, team and motorcycle school settings" },
      { path: "/workspace/backups", uk: "Резервні копії", en: "Backups", descriptionUk: "Створення та відновлення копій даних школи", descriptionEn: "Create and restore school data backups" },
      { path: "/workspace/switch-organization", uk: "Робочий простір", en: "Workspace", descriptionUk: "Вибір активної організації", descriptionEn: "Choose the active organization" },
      { path: "/workspace/instructor", uk: "Простір інструктора", en: "Instructor workspace", descriptionUk: "Призначені заняття та робота в Android-застосунку", descriptionEn: "Assigned lessons and work in the Android app" },
      { path: "/workspace/personal", uk: "Особистий простір", en: "Personal workspace", descriptionUk: "Особисті заняття та календар інструктора", descriptionEn: "Personal lessons and instructor calendar" },
    ];
    return pages.find(page => pathname === page.path || pathname.startsWith(page.path + "/")) ?? {
      uk: "Огляд мотошколи", en: "School overview",
      descriptionUk: "Щоденна робота та керування мотошколою", descriptionEn: "Daily operations and motorcycle school management",
    };
  })();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { language, setLanguage, theme, setTheme } = usePreferences();
  const { soundEnabled, toggleSound } = useNotificationSound();
  const [soundError, setSoundError] = useState(false);
  useEffect(() => {
    const showError = () => setSoundError(true);
    window.addEventListener("notification-sound-error", showError);
    return () => window.removeEventListener("notification-sound-error", showError);
  }, []);
  useEffect(() => setMobileMenuOpen(false), [pathname]);
  const links = canManageLearning ? [
    ...managementLinks,
    ...(hasPersonalWorkspace ? [{ href: "/workspace/personal", path: "/workspace/personal", labelUk: "Особистий простір", labelEn: "Personal workspace", icon: "⌂" }] : []),
    ...(showOrganizations ? [{ href: "/workspace/organizations", path: "/workspace/organizations", labelUk: "Керування школою", labelEn: "School management", icon: "⚙" }] : []),
    { href: "/workspace/backups", path: "/workspace/backups", labelUk: "Резервні копії", labelEn: "Backups", icon: "↥" },
    ...(hasMultipleOrganizations ? [{ href: "/workspace/switch-organization", path: "/workspace/switch-organization", labelUk: "Змінити середовище", labelEn: "Switch workspace", icon: "⇄" }] : []),
  ] : [
    ...(hasPersonalWorkspace ? [{ href: "/workspace/personal", path: "/workspace/personal", labelUk: "Особистий простір", labelEn: "Personal workspace", icon: "⌂" }] : []),
    { href: "/workspace/instructor", path: "/workspace/instructor", labelUk: "Мій простір", labelEn: "My workspace", icon: "⌂" },
  ];
  const closeMenu = () => setMobileMenuOpen(false);
  return <>
    <aside onKeyDown={event => { if (event.key === "Escape") closeMenu(); }} className={`instructor-sidebar${mobileMenuOpen ? " is-open" : ""}`} aria-label={language === "uk" ? "Бічна навігація" : "Sidebar navigation"}>
      <a className="instructor-sidebar-brand" href={canManageLearning ? "/workspace" : "/workspace/instructor"} aria-label="Instructor Pro">
        <span className="instructor-app-brand-mark" aria-hidden="true">IP</span><span>Instructor <b>Pro</b></span>
      </a>
      <div className="instructor-sidebar-caption">{language === "uk" ? "РОБОЧИЙ ПРОСТІР" : "WORKSPACE"}</div>
      <nav className="instructor-sidebar-nav" aria-label={language === "uk" ? "Основна навігація" : "Main navigation"}>
        {links.map(link => {
          const active = link.path === "/workspace" ? pathname === link.path : pathname === link.path || pathname.startsWith(`${link.path}/`);
          return <a key={link.href} href={link.href} className={active ? "instructor-sidebar-link active" : "instructor-sidebar-link"} aria-current={active ? "page" : undefined} onClick={closeMenu}>
            <span className="instructor-sidebar-icon" aria-hidden="true">{link.icon}</span><span>{language === "uk" ? link.labelUk : link.labelEn}</span>
          </a>;
        })}
      </nav>
      <div className="instructor-sidebar-bottom">
        <span>{language === "uk" ? "НАЛАШТУВАННЯ" : "SETTINGS"}</span>
        <button type="button" className="instructor-sidebar-setting" onClick={() => { setSoundError(false); void toggleSound(); }} aria-pressed={soundEnabled} aria-label={soundEnabled ? "Вимкнути звук заявок" : "Увімкнути звук заявок"} title={soundEnabled ? "Звук заявок увімкнено" : "Увімкнути звук заявок"}><span aria-hidden="true">{soundEnabled ? "🔊" : "🔇"}</span>{soundEnabled ? (language === "uk" ? "Звук заявок увімкнено" : "Booking sounds on") : (language === "uk" ? "Увімкнути звук заявок" : "Enable booking sounds")}</button>
        {soundError ? <small role="alert">{language === "uk" ? "Браузер не дозволив увімкнути звук." : "The browser did not allow audio."}</small> : null}
        <button type="button" className="instructor-sidebar-setting" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>{theme === "dark" ? (language === "uk" ? "Світла тема" : "Light theme") : (language === "uk" ? "Темна тема" : "Dark theme")}</button>
        <button type="button" className="instructor-sidebar-setting" onClick={() => setLanguage(language === "uk" ? "en" : "uk")}><span aria-hidden="true">文</span>{language === "uk" ? "English" : "Українська"}</button>
      </div>
    </aside>
    {mobileMenuOpen ? <button type="button" className="instructor-sidebar-backdrop" aria-label={language === "uk" ? "Закрити меню" : "Close menu"} onClick={closeMenu} /> : null}
    <header className="instructor-workspace-topbar" onKeyDown={event => { if (event.key === "Escape") closeMenu(); }}>
      <button type="button" className="instructor-mobile-menu-toggle" aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? "Закрити меню" : "Відкрити меню"} onClick={() => setMobileMenuOpen(value => !value)}><span aria-hidden="true">{mobileMenuOpen ? "×" : "☰"}</span></button>
      <div className="instructor-topbar-context"><span>INSTRUCTOR PRO</span><strong>{language === "uk" ? pageCopy.uk : pageCopy.en}</strong><small>{language === "uk" ? pageCopy.descriptionUk : pageCopy.descriptionEn}</small></div>
      <div className="instructor-topbar-status">{language === "uk" ? "ВЕБВЕРСІЯ" : "WEB APP"}</div>
    </header>
  </>;
}
