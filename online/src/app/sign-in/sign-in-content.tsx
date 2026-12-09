"use client";

import { usePreferences } from "../preferences-provider";
import { SignInButton } from "./sign-in-button";

export function SignInContent({ errorMessage }: { errorMessage: string | null }) {
  const { t } = usePreferences();
  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">INSTRUCTOR PRO</span>
        <h1>{t("Вхід або реєстрація")}</h1>
        <p>{t("Увійдіть через Google або створіть новий обліковий запис. Після реєстрації для вас буде створено робочий простір інструктора.")}</p>
        {errorMessage ? <p role="alert" className="status muted">{t(errorMessage)}</p> : null}
        <SignInButton />
      </section>
    </main>
  );
}
