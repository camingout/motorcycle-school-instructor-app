"use client";

import { usePreferences } from "../preferences-provider";
import { useState } from "react";
import type { AvailableOrganization } from "@/lib/organization-context";

export function OrganizationSelector({
  organizations,
  selectedOrganizationId,
}: {
  organizations: AvailableOrganization[];
  selectedOrganizationId?: string | null;
}) {
  const { t } = usePreferences();
  const initialOrganizationId = organizations.some(
    (organization) => organization.organizationId === selectedOrganizationId,
  )
    ? selectedOrganizationId!
    : organizations[0]?.organizationId ?? "";
  const [organizationId, setOrganizationId] = useState(initialOrganizationId);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId || isSaving) return;

    setIsSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(result?.error ?? "Не вдалося вибрати організацію.");
      }

      // The server has stored the HttpOnly active-organization cookie.
      // Do a full navigation so the destination server page resolves its context
      // from that cookie instead of refreshing this selector in place.
      window.location.assign("/private-test");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
      setIsSaving(false);
    }
  }

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">{t("ВИБІР РОБОЧОГО ПРОСТОРУ")}</span>
        <h1>{t("Оберіть організацію")}</h1>
        <p>{t("Ваш обліковий запис має доступ до кількох організацій. Виберіть, з якою працювати зараз.")}</p>
        <form onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="active-organization">{t("Організація")}</label>
          <select
            id="active-organization"
            className="field-control"
            value={organizationId}
            onChange={(event) => setOrganizationId(event.target.value)}
            disabled={isSaving}
          >
            {organizations.map((organization) => (
              <option key={organization.organizationId} value={organization.organizationId}>
                {organization.organizationName} · {organization.role}
              </option>
            ))}
          </select>
          {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
          <button className="button" type="submit" disabled={isSaving || !organizationId}>
            {isSaving ? t("Застосовуємо…") : t("Продовжити")}
          </button>
        </form>
      </section>
    </main>
  );
}
