"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { usePreferences } from "../../preferences-provider";

export function InviteAcceptClient({ token, authenticated }: { token: string; authenticated: boolean }) {
  const { t } = usePreferences();
  const router = useRouter();
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function accept() {
    if (isSaving) return;
    setIsSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json() as { error?: string; role?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося прийняти запрошення.");
      router.push(result.role === "instructor" ? "/workspace/instructor" : "/private-test");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">INSTRUCTOR PRO</span>
        <h1>{t("Запрошення до мотошколи")}</h1>
        <p>{authenticated
          ? t("Увійшли в акаунт Google. Прийміть запрошення, щоб приєднатися до мотошколи.")
          : t("Щоб прийняти запрошення, увійдіть через Google тим самим email, на який його надіслано.")}</p>
        {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
        {!token ? <p role="alert" className="status muted">{t("Посилання запрошення недійсне.")}</p> : authenticated ? (
          <button className="button" type="button" onClick={() => void accept()} disabled={isSaving}>
            {isSaving ? t("Приймаємо…") : t("Прийняти запрошення")}
          </button>
        ) : (
          <button className="button" type="button" onClick={() => void signIn("google", { callbackUrl: `/invite/accept?token=${encodeURIComponent(token)}` })}>
            {t("Увійти через Google")}
          </button>
        )}
      </section>
    </main>
  );
}
