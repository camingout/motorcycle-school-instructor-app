"use client";

import { useEffect, useState } from "react";

type AccessState = "loading" | "not_requested" | "pending" | "approved" | "consumed" | "owned" | "revoked";

export function CreateSchoolForm() {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [access, setAccess] = useState<AccessState>("loading");

  async function refreshAccess() {
    const response = await fetch("/api/school-creation-access", { cache: "no-store" });
    if (!response.ok) throw new Error("Не вдалося перевірити статус запиту.");
    const result = await response.json() as { status: AccessState };
    setAccess(result.status);
  }

  useEffect(() => { void refreshAccess().catch((cause) => setError(cause instanceof Error ? cause.message : "Помилка")); }, []);

  async function requestAccess() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/school-creation-access", { method: "POST" });
      const result = await response.json() as { status?: AccessState; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося надіслати запит.");
      setAccess(result.status ?? "pending");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally { setSaving(false); }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || access !== "approved") return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/create", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося створити мотошколу.");
      window.location.assign("/private-test");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
      setSaving(false);
      await refreshAccess().catch(() => undefined);
    }
  }

  if (access === "loading") return <p role="status">Перевіряємо статус доступу…</p>;
  if (access === "owned" || access === "consumed") return <p>Дозвіл на створення школи вже використано. Якщо школа не відображається, зверніться до підтримки.</p>;
  if (access === "pending") return <section className="status muted" aria-live="polite">
    <h2>Запит надіслано</h2>
    <p>Очікуємо підтвердження оплати адміністратором. Щойно доступ буде надано, тут з’явиться можливість створити школу.</p>
    <button className="button" type="button" disabled={saving} onClick={() => { setSaving(true); void refreshAccess().catch((cause) => setError(cause instanceof Error ? cause.message : "Помилка")).finally(() => setSaving(false)); }}>
      {saving ? "Перевіряємо…" : "Перевірити статус"}
    </button>
    {error ? <p role="alert">{error}</p> : null}
  </section>;
  if (access === "revoked") return <section className="status muted" aria-live="polite">
    <h2>Попередній дозвіл відкликано</h2>
    <p>Цей дозвіл більше не дійсний. Якщо ви все ще плануєте створити мотошколу, можете надіслати новий запит на підтвердження оплати.</p>
    <button className="button" type="button" disabled={saving} onClick={() => void requestAccess()}>
      {saving ? "Надсилаємо…" : "Надіслати новий запит"}
    </button>
    {error ? <p role="alert">{error}</p> : null}
  </section>;
  if (access === "not_requested") return <section>
    <p>Створення однієї школи відкривається після разової оплати та ручного підтвердження адміністратором. Абонплата за користування школою буде окремою.</p>
    <button className="button" type="button" disabled={saving} onClick={() => void requestAccess()}>
      {saving ? "Надсилаємо…" : "Надіслати запит на доступ"}
    </button>
    {error ? <p role="alert" className="status muted">{error}</p> : null}
  </section>;

  return <form onSubmit={submit}>
    <label className="field-label" htmlFor="school-name">Назва мотошколи</label>
    <input id="school-name" className="field-control" value={name}
      onChange={(event) => setName(event.target.value)} maxLength={160} required
      placeholder="Наприклад, Moto School" disabled={saving} />
    <p className="status muted">Оплату підтверджено. Дозвіл можна використати для створення однієї школи.</p>
    {error ? <p role="alert" className="status muted">{error}</p> : null}
    <button className="button" type="submit" disabled={saving || !name.trim()}>
      {saving ? "Створюємо…" : "Створити мотошколу"}
    </button>
  </form>;
}
