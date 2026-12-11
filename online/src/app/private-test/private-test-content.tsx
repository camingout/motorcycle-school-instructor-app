"use client";

import { usePreferences } from "../preferences-provider";
import { SignOutButton } from "./sign-out-button";
import { TestDataReset } from "./test-data-reset";
import { TestDataGenerate } from "./test-data-generate";

export function PrivateTestContent({ email, organizationName, role, organizationsCount }: {
  email: string; organizationName: string; role: string; organizationsCount: number;
}) {
  const { t } = usePreferences();
  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">PRIVATE TEST AREA</span>
        <h1>{t("Тестування зв’язку")}</h1>
        <p>{t("Авторизовано як")} <strong>{email}</strong>.</p>
        <p>{t("Організація:")} <strong>{organizationName}</strong> · {t("роль:")} <strong>{t(role)}</strong>.</p>
        {organizationsCount > 1 ? <a className="text-link" href="/private-test/organizations">{t("Змінити організацію")}</a> : null}
        <p>{t("Це приватна зона для перевірки обміну даними між Android-застосунком і сервером. Реальні дані учнів тут поки не зберігаються.")}</p>
        <div className="status"><span className="dot" /> {t("Активне членство підтверджено сервером")}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="button" href="/private-test/schedule">{t("Налаштувати графік роботи")}</a>
          <a className="button secondary" href="/private-test/students">{t("Довідник учнів")}</a>
          {role === "owner" || role === "admin" ? <a className="button secondary" href="/private-test/backups">{t("Резервні копії")}</a> : null}
        </div>
        {process.env.NEXT_PUBLIC_ENABLE_TEST_DATA_GENERATION === "true" && (role === "owner" || role === "admin") ? <TestDataGenerate /> : null}
        {process.env.NEXT_PUBLIC_ENABLE_TEST_DATA_RESET === "true" && (role === "owner" || role === "admin") ? <TestDataReset organizationsCount={organizationsCount} /> : null}
        <div><SignOutButton /></div>
      </section>
    </main>
  );
}
