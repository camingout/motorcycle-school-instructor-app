"use client";
import { usePreferences } from "../preferences-provider";
import { SignOutButton } from "./sign-out-button";

export function PrivateTestContent({ email, organizationName, role, organizationsCount }: { email: string; organizationName: string; role: string; organizationsCount: number }) {
  const { t } = usePreferences();
  const owner = role === "owner";
  const actions = [
    { href: "/private-test/schedule", icon: "▦", title: "Розклад занять", description: "Створюйте записи, перевіряйте часові слоти та керуйте заняттями.", action: "Відкрити розклад", primary: true },
    { href: "/private-test/students", icon: "♙", title: "Учні", description: "Переглядайте учнів та їхні навчальні записи.", action: "Відкрити учнів" },
    { href: "/private-test/learning", icon: "▤", title: "Навчальні програми", description: "Керуйте типами занять і програмами навчання.", action: "Переглянути програми" },
    { href: "/private-test/organizations", icon: "⌂", title: "Налаштування школи", description: "Філії, команда, запрошення та параметри мотошколи.", action: "Керувати школою" },
    ...(owner ? [{ href: "/private-test/backups", icon: "↥", title: "Резервні копії", description: "Створення та перегляд резервних копій даних школи.", action: "Відкрити резервні копії" }] : []),
  ];
  return <main className="workspace-page"><div className="workspace-container">
    <section className="workspace-welcome"><div>
      <span className="workspace-eyebrow">{t(owner ? "РОБОЧИЙ ПРОСТІР ВЛАСНИКА" : "РОБОЧИЙ ПРОСТІР АДМІНІСТРАТОРА")}</span>
      <h1>{t(owner ? "Керуйте своєю мотошколою" : "Організовуйте щоденну роботу школи")}</h1>
      <p>{t(owner ? "Усі основні інструменти школи — в одному місці. Оберіть завдання та переходьте безпосередньо до роботи." : "Розклад, учні та навчальні процеси зібрані в одному робочому просторі.")}</p>
    </div><aside className="workspace-context"><span className="workspace-context-label">{t("АКТИВНА МОТОШКОЛА")}</span><strong>{organizationName}</strong><span className="workspace-context-user">{email}</span><span className="workspace-role-pill">{t(owner ? "Власник" : "Адміністратор")}</span></aside></section>
    <section className="workspace-section-heading"><div><span className="workspace-eyebrow">{t("РОБОЧІ ІНСТРУМЕНТИ")}</span><h2>{t("З чого почнемо?")}</h2></div>{organizationsCount > 1 ? <a className="workspace-text-link" href="/private-test/switch-organization">{t("Змінити робочий простір")} →</a> : null}</section>
    <section className="workspace-action-grid" aria-label={t("Робочі інструменти")}>{actions.map(item => <a key={item.href} href={item.href} className={item.primary ? "workspace-action-card workspace-action-primary" : "workspace-action-card"}><span className="workspace-action-icon" aria-hidden="true">{item.icon}</span><span className="workspace-action-title">{t(item.title)}</span><span className="workspace-action-description">{t(item.description)}</span><span className="workspace-action-link">{t(item.action)} <span aria-hidden="true">→</span></span></a>)}</section>
    <section className="workspace-bottom-row"><div className="workspace-tip"><span className="workspace-tip-icon" aria-hidden="true">✦</span><div><strong>{t("Починайте з розкладу")}</strong><p>{t("На сторінці розкладу можна створити заняття, перевірити зайнятість і переглянути всі записи за місяць.")}</p></div><a href="/private-test/schedule">{t("До розкладу")} →</a></div><div className="workspace-account"><span>{t("Обліковий запис")}</span><strong>{email}</strong><SignOutButton /></div></section>
  </div></main>;
}
