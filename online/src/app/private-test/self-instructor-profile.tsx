"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePreferences } from "../preferences-provider";

export function SelfInstructorProfile() {
  const router = useRouter();
  const { t } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createProfile() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/instructors/self", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося створити профіль інструктора.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <span className="eyebrow">{t("ПРОФІЛЬ ІНСТРУКТОРА")}</span>
      <h1>{t("Проводити заняття в цій мотошколі?")}</h1>
      <p>{t("Власник або адміністратор може працювати без профілю інструктора. Створіть його лише якщо плануєте проводити заняття та бачити їх у власному календарі.")}</p>
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
      <button className="button" type="button" onClick={() => void createProfile()} disabled={busy}>
        {busy ? t("Створюємо…") : t("Створити мій профіль інструктора")}
      </button>
    </section>
  );
}
