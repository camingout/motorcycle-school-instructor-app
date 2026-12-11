"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePreferences } from "../preferences-provider";
import type { AvailableOrganization } from "@/lib/organization-context";
import { OrganizationInvitations } from "./organization-invitations";
import { OrganizationMembers } from "./organization-members";
import { SelfInstructorProfile } from "./self-instructor-profile";
import { OrganizationProposals } from "./organization-proposals";
import { OrganizationBusySlots } from "./organization-busy-slots";
import { OrganizationSchools } from "./organization-schools";
import { OrganizationSchoolAssignments } from "./organization-school-assignments";

type ManagementTab = "general" | "profile" | "team" | "rescheduling";

export function OrganizationManagement({
  organizations,
  selectedOrganizationId,
  canManage,
  actorRole,
  canCreateInstructorProfile,
}: {
  organizations: AvailableOrganization[];
  selectedOrganizationId?: string | null;
  canManage: boolean;
  actorRole: "owner" | "admin" | "instructor" | null;
  canCreateInstructorProfile: boolean;
}) {
  const router = useRouter();
  const { t } = usePreferences();
  const [name, setName] = useState("");
  const [activeOrganizationId, setActiveOrganizationId] = useState(
    selectedOrganizationId ?? organizations[0]?.organizationId ?? "",
  );
  const [activeTab, setActiveTab] = useState<ManagementTab>("general");
  const [isSelecting, setIsSelecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdName, setCreatedName] = useState("");

  async function handleOrganizationSelect() {
    if (!activeOrganizationId || isSelecting) return;
    setIsSelecting(true);
    setError("");
    try {
      const response = await fetch("/api/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: activeOrganizationId }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "Не вдалося вибрати організацію.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setIsSelecting(false);
    }
  }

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

  const tabs: { id: ManagementTab; label: string }[] = [
    { id: "general", label: "Загальне" },
    { id: "profile", label: "Мій профіль" },
    { id: "team", label: "Команда" },
    { id: "rescheduling", label: "Перенесення занять" },
  ];

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>

      <nav aria-label="Розділи керування мотошколою" className="management-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? "button" : "button secondary"}
            aria-current={activeTab === tab.id ? "page" : undefined}
            onClick={() => setActiveTab(tab.id)}
          >
            {t(tab.label)}
          </button>
        ))}
      </nav>

      {activeTab === "general" ? (
        <>
          {canManage && (actorRole === "owner" || actorRole === "admin") ? <><OrganizationSchools /><OrganizationSchoolAssignments /></> : null}
          {organizations.length > 1 ? (
            <section className="panel">
              <span className="eyebrow">{t("РОБОЧІ ПРОСТОРИ")}</span>
              <h1>{t("Ваші організації")}</h1>
              <label className="field-label" htmlFor="active-organization">{t("Активна організація")}</label>
              <select
                id="active-organization"
                className="field-control"
                value={activeOrganizationId}
                onChange={(event) => setActiveOrganizationId(event.target.value)}
                disabled={isSelecting}
              >
                {organizations.map((organization) => (
                  <option key={organization.organizationId} value={organization.organizationId}>
                    {organization.organizationName} · {t(organization.role)}
                  </option>
                ))}
              </select>
              <button className="button secondary" type="button" onClick={handleOrganizationSelect} disabled={isSelecting || !activeOrganizationId}>
                {isSelecting ? t("Застосовуємо…") : t("Змінити активну організацію")}
              </button>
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
        </>
      ) : null}

      {activeTab === "profile" ? (
        canCreateInstructorProfile
          ? <SelfInstructorProfile />
          : <section className="panel">
              <span className="eyebrow">{t("МІЙ ПРОФІЛЬ")}</span>
              <h1>{t("Профіль інструктора")}</h1>
              <p>{t("Ваш профіль інструктора для активної мотошколи вже створено або для цієї дії потрібні права власника чи адміністратора.")}</p>
            </section>
      ) : null}

      {activeTab === "team" && canManage && (actorRole === "owner" || actorRole === "admin") ? (
        <>
          <OrganizationMembers actorRole={actorRole} />
          <OrganizationInvitations actorRole={actorRole} />
        </>
      ) : null}

      {activeTab === "rescheduling" && canManage && (actorRole === "owner" || actorRole === "admin") ? (
        <>
          <OrganizationProposals />
          <OrganizationBusySlots />
        </>
      ) : null}

      {(activeTab === "team" || activeTab === "rescheduling") && !(canManage && (actorRole === "owner" || actorRole === "admin")) ? (
        <section className="panel">
          <p>{t("Цей розділ доступний власнику або адміністратору мотошколи.")}</p>
        </section>
      ) : null}
    </main>
  );
}
