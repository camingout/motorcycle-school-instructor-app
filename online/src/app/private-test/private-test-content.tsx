"use client";

import { usePreferences } from "../preferences-provider";
import { SignOutButton } from "./sign-out-button";

export function PrivateTestContent({ email, organizationName, role, organizationsCount }: {
  email: string; organizationName: string; role: string; organizationsCount: number;
}) {
  const { t } = usePreferences();
  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">{t("ПАНЕЛЬ КЕРУВАННЯ")}</span>
        <h1>{role === "owner" ? t("Кабінет власника мотошколи") : t("Кабінет адміністратора мотошколи")}</h1>
        <p>{t("Авторизовано як")} <strong>{email}</strong>.</p>
        <p>{t("Організація:")} <strong>{organizationName}</strong> · {t("роль:")} <strong>{t(role)}</strong>.</p>
        {organizationsCount > 1 ? <a className="text-link" href="/private-test/organizations">{t("Мої мотошколи")}</a> : null}
        <p>{role === "owner"
          ? t("Керуйте мотошколою, командою, учнями, навчальними програмами та робочими процесами.")
          : t("Керуйте щоденними процесами мотошколи в межах наданих адміністративних прав.")}</p>
        <div className="status"><span className="dot" /> {t("Активне членство підтверджено сервером")}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="button" href="/private-test/schedule">{t("Налаштувати графік роботи")}</a>
          <a className="button secondary" href="/private-test/students">{t("Довідник учнів")}</a>
          {role === "owner" || role === "admin" ? <a className="button secondary" href="/private-test/organizations">{t("Керувати мотошколою")}</a> : null}
          {role === "owner" || role === "admin" ? <a className="button secondary" href="/private-test/backups">{t("Резервні копії")}</a> : null}
        </div>
        <div><SignOutButton /></div>
      </section>
    </main>
  );
}
