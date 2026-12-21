"use client";

import { useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { usePreferences } from "../preferences-provider";
import type { AvailableOrganization } from "@/lib/organization-context";
import { OrganizationInvitations } from "./organization-invitations";
import { OrganizationMembers } from "./organization-members";
import { SelfInstructorProfile } from "./self-instructor-profile";
import { OrganizationSchools } from "./organization-schools";
import { OrganizationSchoolAssignments } from "./organization-school-assignments";
import { OrganizationWeeklyScheduleEditor } from "./schedule/organization-weekly-schedule-editor";
import { OrganizationScheduleExceptionsEditor } from "./schedule/organization-schedule-exceptions-editor";
import { SchoolSiteSettings } from "./organization-school-site";

type ManagementTab = "general" | "profile" | "team" | "site";

export function OrganizationManagement({
  organizations,
  selectedOrganizationId,
  canManage,
  actorRole,
  canManageInstructorProfile,
  instructorProfileActive,
}: {
  organizations: AvailableOrganization[];
  selectedOrganizationId?: string | null;
  canManage: boolean;
  actorRole: "owner" | "admin" | "instructor" | null;
  canManageInstructorProfile: boolean;
  instructorProfileActive: boolean;
}) {
  const router = useRouter();
  const { t } = usePreferences();
  const [activeOrganizationId, setActiveOrganizationId] = useState(
    selectedOrganizationId ?? organizations[0]?.organizationId ?? "",
  );
  const [activeTab, setActiveTab] = useState<ManagementTab>("general");
  const [isSelecting, setIsSelecting] = useState(false);
  const [error, setError] = useState("");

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

  const tabs: { id: ManagementTab; label: string }[] = [
    { id: "general", label: "Загальне" },
    { id: "profile", label: "Мій профіль" },
    { id: "team", label: "Команда" },
    { id: "site", label: "Сайт школи" },
  ];

  function handleTabKeyDown(event: KeyboardEvent<HTMLElement>) {
    const currentIndex = tabs.findIndex(tab => tab.id === activeTab);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`organization-management-tab-${nextTab.id}`)?.focus();
  }

  return (
    <main className="shell narrow organization-management-page">
      <a className="back" href="/">← Instructor Pro</a>

      <nav role="tablist" aria-label="Розділи керування мотошколою" className="management-tabs organization-management-tabs" onKeyDown={handleTabKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            id={`organization-management-tab-${tab.id}`}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls="organization-management-panel"
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={activeTab === tab.id ? "button" : "button secondary"}
            onClick={() => setActiveTab(tab.id)}
          >
            {t(tab.label)}
          </button>
        ))}
      </nav>

      <div id="organization-management-panel" role="tabpanel" tabIndex={0} aria-labelledby={`organization-management-tab-${activeTab}`}>
      {activeTab === "general" ? (
        <>
          {canManage && (actorRole === "owner" || actorRole === "admin") ? (
            <>
              <OrganizationSchools />
              <OrganizationSchoolAssignments />
              <section className="panel">
                <span className="eyebrow">{t("ОРГАНІЗАЦІЯ")}</span>
                <h2>{t("Вітрина мотошколи")}</h2>
                <p>{t("Загальний інформаційний графік організації та особливі дні. Це вітрина мотошколи, вона не визначає операційну доступність окремих філій.")}</p>
                <OrganizationWeeklyScheduleEditor />
                <OrganizationScheduleExceptionsEditor />
              </section>
            </>
          ) : null}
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
        </>
      ) : null}

      {activeTab === "profile" ? (
        canManageInstructorProfile
          ? <SelfInstructorProfile isActive={instructorProfileActive} />
          : <section className="panel">
              <span className="eyebrow">{t("МІЙ ПРОФІЛЬ")}</span>
              <h1>{t("Профіль інструктора")}</h1>
              <p>{t("Керування профілем інструктора доступне власнику або адміністратору мотошколи.")}</p>
            </section>
      ) : null}

      {activeTab === "team" && canManage && (actorRole === "owner" || actorRole === "admin") ? (
        <>
          <OrganizationMembers actorRole={actorRole} />
          <OrganizationInvitations actorRole={actorRole} />
        </>
      ) : null}

      {activeTab === "team" && !(canManage && (actorRole === "owner" || actorRole === "admin")) ? (
        <section className="panel">
          <p>{t("Цей розділ доступний власнику або адміністратору мотошколи.")}</p>
        </section>
      ) : null}

      {activeTab === "site" && canManage && (actorRole === "owner" || actorRole === "admin") ? (
        <SchoolSiteSettings />
      ) : null}

      {activeTab === "site" && !(canManage && (actorRole === "owner" || actorRole === "admin")) ? (
        <section className="panel">
          <p>{t("Керування сайтом школи доступне власнику або адміністратору мотошколи.")}</p>
        </section>
      ) : null}
      </div>
    </main>
  );
}
