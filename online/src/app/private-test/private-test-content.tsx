"use client";
import { usePreferences } from "../preferences-provider";
import { SignOutButton } from "./sign-out-button";

export function PrivateTestContent({ email, organizationName, role, organizationsCount }: { email: string; organizationName: string; role: string; organizationsCount: number }) {
  const { t } = usePreferences();
  const owner = role === "owner";
  const modules = [
    { href: "/private-test/students", icon: "♙", number: "02", title: "Учні", description: "Картки учнів, навчальний прогрес та історія занять.", action: "Відкрити учнів" },
    { href: "/private-test/learning", icon: "▤", number: "03", title: "Навчальні програми", description: "Програми, типи занять і правила навчання.", action: "Керувати програмами" },
    { href: "/private-test/organizations", icon: "⚙", number: "04", title: "Керування школою", description: "Команда, запрошення, філії та параметри мотошколи.", action: "Налаштувати школу" },
    { href: "/private-test/backups", icon: "↥", number: "05", title: "Резервні копії", description: "Створення та перегляд резервних копій даних.", action: "Перейти до копій" },
  ];
  return <main className="workspace-page workspace-dashboard"><div className="workspace-container">
    <section className="dashboard-heading">
      <div className="dashboard-heading-copy">
        <span className="workspace-eyebrow">{t(owner ? "ПАНЕЛЬ ВЛАСНИКА" : "ПАНЕЛЬ АДМІНІСТРАТОРА")}</span>
        <h1>{t(owner ? "Вітаємо у вашій мотошколі" : "Робочий простір школи")}</h1>
        <p>{t("Усе для щоденної роботи зібрано в одному місці. Оберіть потрібний розділ і продовжуйте роботу.")}</p>
      </div>
      <aside className="dashboard-school-card">
        <span className="dashboard-school-symbol" aria-hidden="true">{organizationName.slice(0, 1).toUpperCase()}</span>
        <div><span className="workspace-context-label">{t("АКТИВНА МОТОШКОЛА")}</span><strong>{organizationName}</strong><span className="workspace-context-user">{email}</span></div>
        <span className="workspace-role-pill">{t(owner ? "Власник" : "Адміністратор")}</span>
      </aside>
    </section>
    <section className="dashboard-primary-section">
      <div className="dashboard-section-heading"><div><span className="workspace-eyebrow">{t("ЩОДЕННА РОБОТА")}</span><h2>{t("Почніть із розкладу")}</h2></div><span className="dashboard-step-label">{t("ГОЛОВНИЙ ІНСТРУМЕНТ")} · 01</span></div>
      <a className="dashboard-schedule-card" href="/private-test/schedule#lessons-calendar-title">
        <span className="dashboard-schedule-icon" aria-hidden="true">▦</span>
        <span className="dashboard-schedule-copy"><strong>{t("Розклад занять")}</strong><span>{t("Створюйте записи, перевіряйте вільні часові слоти та переглядайте заняття за місяць.")}</span></span>
        <span className="dashboard-schedule-action">{t("Відкрити розклад")} <span aria-hidden="true">→</span></span>
      </a>
    </section>
    <section className="dashboard-modules-section">
      <div className="dashboard-section-heading"><div><span className="workspace-eyebrow">{t("ІНШІ РОЗДІЛИ")}</span><h2>{t("Керування школою")}</h2></div>{organizationsCount > 1 ? <a className="workspace-text-link" href="/private-test/organizations">{t("Мої мотошколи")} →</a> : null}</div>
      <div className="dashboard-module-grid">{modules.map(item => <a className="dashboard-module-card" href={item.href} key={item.href}><span className="dashboard-module-top"><span className="dashboard-module-icon" aria-hidden="true">{item.icon}</span><span>{item.number}</span></span><strong>{t(item.title)}</strong><p>{t(item.description)}</p><span className="dashboard-module-action">{t(item.action)} <span aria-hidden="true">→</span></span></a>)}</div>
    </section>
    <footer className="dashboard-footer"><div><span className="workspace-context-label">{t("ОБЛІКОВИЙ ЗАПИС")}</span><strong>{email}</strong></div><SignOutButton /></footer>
  </div></main>;
}
