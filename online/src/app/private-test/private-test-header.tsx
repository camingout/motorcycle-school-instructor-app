"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

const links = [
  { href: "/private-test/schedule#lessons-calendar-title", path: "/private-test/schedule", labelUk: "Календар занять", labelEn: "Lesson calendar" },
  { href: "/private-test/students", path: "/private-test/students", labelUk: "Учні", labelEn: "Students" },
  { href: "/private-test/learning", path: "/private-test/learning", labelUk: "Навчальні програми", labelEn: "Learning programs" },
];

export function PrivateTestHeader({ showOrganizations = false, canManageLearning = false, hasMultipleOrganizations = false }: { showOrganizations?: boolean; canManageLearning?: boolean; hasMultipleOrganizations?: boolean }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => setMobileMenuOpen(false), [pathname]);
  const { language, setLanguage, theme, setTheme } = usePreferences();
  const roleLinks = canManageLearning ? links : [];
  const visibleLinks = showOrganizations ? [...roleLinks, { href: "/private-test/organizations", path: "/private-test/organizations", labelUk: "Мотошколи", labelEn: "Schools" }] : roleLinks;

  return (
    <header className="instructor-app-header">
      <div className="instructor-app-header-inner">
        <a className="instructor-app-brand" href="/private-test" aria-label="Instructor Pro">
          <span className="instructor-app-brand-mark" aria-hidden="true">IP</span>
          <span>Instructor <b>Pro</b></span>
        </a>
        <nav id="instructor-app-primary-nav" className={`instructor-app-nav${mobileMenuOpen ? " mobile-open" : ""}`} aria-label={language === "uk" ? "Основна навігація" : "Main navigation"} onKeyDown={event => { if (event.key === "Escape" && mobileMenuOpen) { setMobileMenuOpen(false); document.getElementById("instructor-app-mobile-menu-toggle")?.focus(); } }}>
          {visibleLinks.map((link) => {
            const active = pathname === link.path || pathname.startsWith(`${link.path}/`);
            return <a key={link.href} href={link.href} className={active ? "instructor-app-nav-link active" : "instructor-app-nav-link"} aria-current={active ? "page" : undefined}>
              {language === "uk" ? link.labelUk : link.labelEn}
            </a>;
          })}
          {canManageLearning && hasMultipleOrganizations ? (
            <a
              href="/private-test/switch-organization"
              className={pathname === "/private-test/switch-organization" ? "instructor-app-nav-link active" : "instructor-app-nav-link"}
              aria-current={pathname === "/private-test/switch-organization" ? "page" : undefined}
            >
              {language === "uk" ? "Змінити організацію" : "Switch organization"}
            </a>
          ) : null}
        </nav>
        <div className="instructor-app-header-actions">
          <button type="button" className="instructor-app-tool" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? (language === "uk" ? "Увімкнути світлу тему" : "Switch to light theme") : (language === "uk" ? "Увімкнути темну тему" : "Switch to dark theme")}>
            <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span><span className="instructor-app-tool-label">{theme === "dark" ? (language === "uk" ? "Світла" : "Light") : (language === "uk" ? "Темна" : "Dark")}</span>
          </button>
          <button type="button" className="instructor-app-tool language" onClick={() => setLanguage(language === "uk" ? "en" : "uk")} aria-label={language === "uk" ? "Switch to English" : "Перемкнути на українську"}>
            {language === "uk" ? "EN" : "УКР"}
          </button>
        </div>
        <button id="instructor-app-mobile-menu-toggle" type="button" className="instructor-app-mobile-menu-toggle" aria-label={mobileMenuOpen ? (language === "uk" ? "Закрити меню" : "Close menu") : (language === "uk" ? "Відкрити меню" : "Open menu")} aria-expanded={mobileMenuOpen} aria-controls="instructor-app-primary-nav" onClick={() => setMobileMenuOpen(open => !open)}>
          {language === "uk" ? "Меню" : "Menu"}
        </button>
      </div>
    </header>
  );
}
