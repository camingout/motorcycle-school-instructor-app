"use client";

import { useState } from "react";

export function CreateSchoolForm() {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося створити мотошколу.");
      window.location.assign("/private-test");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label className="field-label" htmlFor="school-name">Назва мотошколи</label>
      <input
        id="school-name"
        className="field-control"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={160}
        required
        placeholder="Наприклад, Moto School"
        disabled={saving}
      />
      {error ? <p role="alert" className="status muted">{error}</p> : null}
      <button className="button" type="submit" disabled={saving || !name.trim()}>
        {saving ? "Створюємо…" : "Створити мотошколу"}
      </button>
    </form>
  );
}
