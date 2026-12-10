"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePreferences } from "../preferences-provider";
import type { AvailableOrganization } from "@/lib/organization-context";

export function OrganizationManagement({
  organizations,
}: {
  organizations: AvailableOrganization[];
}) {
  const router = useRouter();
  const { t } = usePreferences();
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdName, setCreatedName] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !name.trim()) return;

    setIsSaving(true);
    setError("");
    setCreatedName("");
    try {
      const response = await fetch("/api/organizations/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const result = await response.json().catch(() => null) as
        | { error?: string; organization?: { organizationName?: string } }
        | null;
      if (!response.ok) throw new Error(result?.error ?? "Не вдалося створити мотошколу.");
      setCreatedName(result?.organization?.organizationName ?? name.trim());
      setName("");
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
      {organizations.length > 1 ? (
        <section className="panel">
          <span className="eyebrow">{t("РОБОЧІ ПРОСТОРИ")}</span>
          <h1>{t("Ваші організації")}</h1>
          <ul>
            {organizations.map((organization) => (
              <li key={organization.organizationId}>
                <strong>{organization.organizationName}</strong>
                {" · "}{t(organization.role)}
              </li>
            ))}
          </ul>
          <a className="text-link" href="/private-test/organizations/select">
            {t("Змінити активну організацію")}
          </a>
        </section>
      ) : null}
      <section className="panel">
        <span className="eyebrow">{t("НОВА ОРГАНІЗАЦІЯ")}</span>
        <h1>{t("Створити мотошколу")}</h1>
        <p>{t("Ви станете власником мотошколи. Профіль інструктора для цього не потрібен.")}</p>
        <form onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="new-organization-name">{t("Назва мотошколи")}</label>
          <input
            id="new-organization-name"
            className="field-control"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={160}
            required
            disabled={isSaving}
            placeholder={t("Наприклад, Moto School")}
          />
          {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
          {createdName ? <p role="status" className="status">{t("Мотошколу створено:")} {createdName}</p> : null}
          <button className="button" type="submit" disabled={isSaving || !name.trim()}>
            {isSaving ? t("Створюємо…") : t("Створити мотошколу")}
          </button>
        </form>
      </section>
    </main>
  );
}
