"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

const links = [
  { href: "/private-test/schedule#lessons-calendar-title", path: "/private-test/schedule", labelUk: "Календар занять", labelEn: "Lesson calendar" },
  { href: "/private-test/students", path: "/private-test/students", labelUk: "Учні", labelEn: "Students" },
  { href: "/private-test/schedule#working-days-hours", path: "/private-test/schedule", labelUk: "Робочі дні та години", labelEn: "Working hours" },
];

export function PrivateTestHeader({ showOrganizations = false }: { showOrganizations?: boolean }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);
  const { language, setLanguage, theme, setTheme } = usePreferences();
  const visibleLinks = showOrganizations ? [...links, { href: "/private-test/organizations", path: "/private-test/organizations", labelUk: "Мотошколи", labelEn: "Schools" }] : links;

  return (
    <header className="instructor-app-header">
      <div className="instructor-app-header-inner">
        <a className="instructor-app-brand" href="/private-test" aria-label="Instructor Pro">
          <span className="instructor-app-brand-mark" aria-hidden="true">IP</span>
          <span>Instructor <b>Pro</b></span>
        </a>
        <button
          type="button"
          className="instructor-app-mobile-menu-toggle"
          aria-expanded={mobileMenuOpen}
          aria-controls="instructor-app-primary-nav"
          onClick={() => setMobileMenuOpen(open => !open)}
        >
          <span>{language === "uk" ? "Меню" : "Menu"}</span>
          <span className="instructor-app-mobile-menu-chevron" aria-hidden="true">{mobileMenuOpen ? "⌃" : "⌄"}</span>
        </button>
        <nav id="instructor-app-primary-nav" className={`instructor-app-nav${mobileMenuOpen ? " mobile-open" : ""}`} aria-label={language === "uk" ? "Основна навігація" : "Main navigation"}>
          {visibleLinks.map((link, index) => {
            const active = pathname === link.path && index !== 2;
            return <a key={link.href} href={link.href} className={active ? "instructor-app-nav-link active" : "instructor-app-nav-link"} aria-current={active ? "page" : undefined}>
              {language === "uk" ? link.labelUk : link.labelEn}
            </a>;
          })}
        </nav>
        <div className="instructor-app-header-actions">
          <button type="button" className="instructor-app-tool" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? (language === "uk" ? "Увімкнути світлу тему" : "Switch to light theme") : (language === "uk" ? "Увімкнути темну тему" : "Switch to dark theme")}>
            <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span><span>{theme === "dark" ? (language === "uk" ? "Світла" : "Light") : (language === "uk" ? "Темна" : "Dark")}</span>
          </button>
          <button type="button" className="instructor-app-tool language" onClick={() => setLanguage(language === "uk" ? "en" : "uk")} aria-label={language === "uk" ? "Switch to English" : "Перемкнути на українську"}>
            {language === "uk" ? "EN" : "УКР"}
          </button>
        </div>
      </div>
    </header>
  );
}
