"use client";

import { useCallback, useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

type BusySlot = { startsAt: string; endsAt: string; expiresAt: string };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Kyiv",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function OrganizationBusySlots() {
  const { t } = usePreferences();
  const [slots, setSlots] = useState<BusySlot[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/private/instructor-calendar/blocks", { cache: "no-store" });
      const result = await response.json() as { busySlots?: BusySlot[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося завантажити блокування.");
      setSlots(result.busySlots ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="panel">
      <span className="eyebrow">{t("РОЗКЛАД")}</span>
      <h1>{t("Тимчасово недоступні слоти")}</h1>
      <p>{t("Ці інтервали заблоковані для запису. Джерело блокування, інша мотошкола та дані учня не розкриваються.")}</p>
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
      {slots.length === 0 ? <p>{t("Активних блокувань немає.")}</p> : (
        <ul>
          {slots.map((slot, index) => (
            <li key={`${slot.startsAt}-${index}`}>
              <strong>{formatDate(slot.startsAt)} — {formatDate(slot.endsAt)}</strong>
              <div>{t("Блокування діє до")}: {formatDate(slot.expiresAt)}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
