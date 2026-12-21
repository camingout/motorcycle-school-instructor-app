"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePreferences } from "../preferences-provider";

type ProfileSnapshot = {
  instructor: { id: string; displayName: string; isActive: boolean } | null;
  upcomingLessonCount: number;
  confirmedBookingCount: number;
  otherActiveInstructorCount: number;
};

export function SelfInstructorProfile({ isActive }: { isActive: boolean }) {
  const router = useRouter();
  const { t } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(isActive);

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
      if (!response.ok) throw new Error(result.error ?? "Не вдалося активувати профіль інструктора.");
      setActive(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setBusy(false);
    }
  }

  async function deactivateProfile() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const snapshotResponse = await fetch("/api/organizations/instructors/self", { cache: "no-store" });
      const snapshot = await snapshotResponse.json() as ProfileSnapshot & { error?: string };
      if (!snapshotResponse.ok) throw new Error(snapshot.error ?? "Не вдалося перевірити майбутні заняття.");

      const warnings: string[] = [];
      if (snapshot.upcomingLessonCount > 0) {
        warnings.push(`Майбутніх занять у календарі: ${snapshot.upcomingLessonCount}. Вони залишаться в календарі школи.`);
      }
      if (snapshot.otherActiveInstructorCount === 0) {
        warnings.push("Після вимкнення у школі не залишиться активних інструкторів. Нові заняття та онлайн-записи будуть недоступні, доки не активуєте інструктора.");
      }
      if (snapshot.confirmedBookingCount > 0) {
        warnings.push(`Підтверджених онлайн-записів: ${snapshot.confirmedBookingCount}. Їх потрібно буде опрацювати вручну.`);
      }
      const message = [
        "Вимкнути ваш інструкторський профіль у цій мотошколі?",
        "Ви залишитесь власником/адміністратором школи. Нові заняття та онлайн-записи на вас будуть недоступні.",
        ...warnings,
        "Історія, графік і призначення інструктора не видаляються.",
        "Продовжити?",
      ].join("\n\n");
      if (!window.confirm(message)) return;

      const response = await fetch("/api/organizations/instructors/self", { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося вимкнути профіль інструктора.");
      setActive(false);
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
      <p>{t("Власник або адміністратор може керувати школою без активного профілю інструктора. Коли профіль вимкнений, вас не буде серед доступних інструкторів і в графіку онлайн-запису.")}</p>
      <p className="status">{active ? t("Профіль інструктора активний у цій школі.") : t("Профіль інструктора вимкнений у цій школі.")}</p>
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
      {active ? (
        <button className="button secondary" type="button" onClick={() => void deactivateProfile()} disabled={busy}>
          {busy ? t("Вимикаємо…") : t("Не проводжу заняття в цій школі")}
        </button>
      ) : (
        <button className="button" type="button" onClick={() => void createProfile()} disabled={busy}>
          {busy ? t("Активуємо…") : t("Я проводжу заняття в цій школі")}
        </button>
      )}
    </section>
  );
}
