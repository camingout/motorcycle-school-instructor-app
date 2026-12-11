"use client";

import { useState } from "react";

const CONFIRMATION = "ОЧИСТИТИ ТЕСТОВІ ДАНІ";

export function TestDataReset({ organizationsCount }: { organizationsCount: number }) {
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function reset() {
    if (confirmation !== CONFIRMATION || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/private/test-data-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Не вдалося очистити тестові дані.");
      setConfirmation("");
      setMessage(`Очищено ${payload.totalRemoved} записів у ${payload.organizationsReset} організаціях. Можна починати тестування знову.`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Не вдалося очистити тестові дані.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" style={{ marginTop: 18, border: "1px solid #dc8b8b" }}>
      <span className="eyebrow">ТЕСТОВЕ СЕРЕДОВИЩЕ</span>
      <h2>Очищення тестових даних</h2>
      <p>Буде очищено учнів, заняття, оплати, курси, типи занять, графіки, запити на бронювання та черги синхронізації в усіх {organizationsCount} організаціях, де ви власник або адміністратор.</p>
      <p><strong>Залишаться:</strong> облікові записи, організації, школи й філії, членства, профілі інструкторів, підключення Google Calendar та кольори філій. Уже створені події в самому Google Calendar не видаляються.</p>
      <label htmlFor="test-data-reset-confirmation">Для підтвердження введіть: {CONFIRMATION}</label>
      <input
        id="test-data-reset-confirmation"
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
        onClick={() => void reset()}
        style={{ marginTop: 10, background: "#b42318", opacity: busy || confirmation !== CONFIRMATION ? 0.55 : 1 }}
      >
        {busy ? "Очищення…" : "Очистити всі тестові дані"}
      </button>
      {message ? <p role="status" aria-live="polite">{message}</p> : null}
    </section>
  );
}
