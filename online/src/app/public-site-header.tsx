"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "./preferences-provider";
import styles from "./public-site-header.module.css";

type Locale = "uk" | "en";
type Page = "home" | "download" | "demo" | "knowledge";

type Props = {
  locale: Locale;
  currentPage: Page;
  /** Supply this when the translated counterpart exists; otherwise knowledge pages fall back to the language home. */
  languageHref?: string;
  /** Enable after both knowledge-base language routes are published. */
  showKnowledgeBase?: boolean;
};

const copy = {
  uk: {
    home: "Головна",
    download: "Завантажити",
    demo: "Демо",
    knowledge: "База знань",
    language: "EN",
    languageLabel: "English version",
    signIn: "Увійти",
    cta: "Почати роботу",
    openMenu: "Відкрити меню",
    closeMenu: "Закрити меню",
    dark: "Увімкнути темну тему",
    light: "Увімкнути світлу тему",
    navigation: "Головна навігація",
    brand: "Motoinstructor.app — головна",
  },
  en: {
    home: "Home",
    download: "Download",
    demo: "Demo",
    knowledge: "Knowledge Base",
    language: "UA",
    languageLabel: "Ukrainian version",
    signIn: "Sign in",
    cta: "Get started",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    dark: "Switch to dark theme",
    light: "Switch to light theme",
    navigation: "Main navigation",
    brand: "Motoinstructor.app — home",
  },
} satisfies Record<Locale, Record<string, string>>;

export default function PublicSiteHeader({ locale, currentPage, languageHref, showKnowledgeBase = false }: Props) {
  const { theme, setTheme } = usePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const labels = copy[locale];
  const paths = locale === "uk"
    ? { home: "/", download: "/download", demo: "/demo", knowledge: "/knowledge/" }
    : { home: "/en", download: "/en/download", demo: "/en/demo", knowledge: "/en/knowledge/" };

  // A language switch stays on the equivalent page when that translation exists.
  // Knowledge pages can pass an explicit counterpart; until then use the translated home.
  const defaultLanguageHref = currentPage === "knowledge"
    ? (locale === "uk" ? "/en" : "/")
    : locale === "uk"
      ? (currentPage === "download" ? "/en/download" : currentPage === "demo" ? "/en/demo" : "/en")
      : (currentPage === "download" ? "/download" : currentPage === "demo" ? "/demo" : "/");

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  const navItems: { id: Page; href: string; label: string }[] = [
    { id: "home", href: paths.home, label: labels.home },
    { id: "download", href: paths.download, label: labels.download },
    { id: "demo", href: paths.demo, label: labels.demo },
    ...(showKnowledgeBase || currentPage === "knowledge"
      ? [{ id: "knowledge" as const, href: paths.knowledge, label: labels.knowledge }]
      : []),
  ];

  return (
    <header className="mh-header demo-public-header">
      <a className="mh-brand" href={paths.home} aria-label={labels.brand}>
        <span className="mh-brand-mark">M</span>
        <span>motoinstructor<span className="mh-brand-dot">.app</span></span>
      </a>

      <nav
        className={`mh-nav mh-public-nav${mobileMenuOpen ? " is-open" : ""}`}
        id="mh-public-navigation"
        aria-label={labels.navigation}
      >
        {navItems.map((item) => (
          <a
            key={item.id}
            href={item.href}
            aria-current={currentPage === item.id ? "page" : undefined}
            onClick={() => setMobileMenuOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <a
          className={`mh-button mh-button-small ${styles.mobileCta}`}
          href="/sign-in"
          onClick={() => setMobileMenuOpen(false)}
        >
          {labels.cta}<span aria-hidden="true">↗</span>
        </a>
      </nav>

      <div className="mh-header-actions">
        <button
          className="mh-theme-toggle"
          type="button"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? labels.light : labels.dark}
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
        <a
          className="mh-login mh-public-language"
          href={languageHref ?? defaultLanguageHref}
          lang={locale === "uk" ? "en" : "uk"}
          aria-label={labels.languageLabel}
        >
          {labels.language}
        </a>
        <a className="mh-button mh-button-small mh-header-cta" href="/sign-in">
          {labels.cta}<span>↗</span>
        </a>
        <button
          className="mh-mobile-menu-toggle"
          type="button"
          aria-label={mobileMenuOpen ? labels.closeMenu : labels.openMenu}
          aria-expanded={mobileMenuOpen}
          aria-controls="mh-public-navigation"
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          <span aria-hidden="true">{mobileMenuOpen ? "×" : "☰"}</span>
        </button>
      </div>
    </header>
  );
}
