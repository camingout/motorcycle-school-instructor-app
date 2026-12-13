"use client";

import { usePreferences } from "../preferences-provider";
import { SignInButton } from "./sign-in-button";

export function SignInContent({ errorMessage, callbackUrl }: { errorMessage: string | null; callbackUrl: string }) {
  const { t } = usePreferences();
  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">INSTRUCTOR PRO</span>
        <h1>{t("Вхід або реєстрація")}</h1>
        <p>{t("Увійдіть через Google. Якщо ви створюєте мотошколу, після входу відкриється коротке налаштування вашого робочого простору.")}</p>
        {errorMessage ? <p role="alert" className="status muted">{t(errorMessage)}</p> : null}
        <SignInButton callbackUrl={callbackUrl} />
      </section>
    </main>
  );
}
