"use client";

import { useState } from "react";

const CONFIRMATION = "ЗГЕНЕРУВАТИ ТЕСТОВІ ЗАНЯТТЯ";

export function TestDataGenerate() {
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function generate() {
    if (confirmation !== CONFIRMATION || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/private/test-data-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Не вдалося згенерувати тестові дані.");
      setConfirmation("");
      setMessage(`Створено ${payload.studentsCreated} тестових учнів і ${payload.lessonsCreated} занять за ${payload.days} днів. Період: ${payload.dateFrom} — ${payload.dateTo}.`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Не вдалося згенерувати тестові дані.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" style={{ marginTop: 18, border: "1px solid #4bd0a055" }}>
      <span className="eyebrow">ТЕСТОВЕ СЕРЕДОВИЩЕ</span>
      <h2>Генерація тестових занять</h2>
      <p>Створить 100 синтетичних учнів і від 5 до 8 занять щодня з 01.04.2026 до 01.11.2026 включно (орієнтовно 1 075–1 720 занять). Використовуються поточні активні типи занять і філії організації. Записи отримають службову позначку для тестування.</p>
      <p><strong>Безпека:</strong> генератор працює лише в поточній організації, не змінює наявні записи та не створює подій у Google Calendar. Повторний запуск заблоковано, доки набір не буде очищено.</p>
      <label htmlFor="test-data-generate-confirmation">Для підтвердження введіть: {CONFIRMATION}</label>
      <input
        id="test-data-generate-confirmation"
        value={confirmation}
        onChange={event => setConfirmation(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        style={{ display: "block", width: "100%", marginTop: 8, padding: 10, border: "1px solid #cbd5e1", borderRadius: 8 }}
      />
      <button
        type="button"
        className="button"
        disabled={busy || confirmation !== CONFIRMATION}
        onClick={() => void generate()}
        style={{ marginTop: 10, opacity: busy || confirmation !== CONFIRMATION ? 0.55 : 1 }}
      >
        {busy ? "Генерація…" : "Згенерувати тестовий масив"}
      </button>
      {message ? <p role="status" aria-live="polite">{message}</p> : null}
    </section>
  );
}
