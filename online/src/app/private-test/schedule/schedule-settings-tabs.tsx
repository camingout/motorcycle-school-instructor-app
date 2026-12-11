"use client";

import { useEffect, useMemo, useState } from "react";
import { LessonsCalendarPanel } from "./lessons-calendar-panel";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";
import { OrganizationWeeklyScheduleEditor } from "./organization-weekly-schedule-editor";
import { OrganizationScheduleExceptionsEditor } from "./organization-schedule-exceptions-editor";

type School = { id: string; name: string; color: string; isActive: boolean; kind: "main" | "branch" };

const tabs = [
  { id: "lessons", label: "Заняття" },
  { id: "instructor", label: "Графік інструктора" },
  { id: "school", label: "Графік філії" },
  { id: "exceptions", label: "Особливі дні філії" },
  { id: "showcase", label: "Вітрина мотошколи" },
  { id: "showcase-exceptions", label: "Винятки вітрини" },
] as const;

export function ScheduleSettingsTabs({
  organizationId,
  organizationName,
}: {
  organizationId: string;
  organizationName: string;
}) {
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["id"]>("lessons");
  const [schools, setSchools] = useState<School[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState("");
  const [schoolsLoading, setSchoolsLoading] = useState(true);
  const [schoolError, setSchoolError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadSchools() {
      try {
        const response = await fetch("/api/organizations/schools", { cache: "no-store" });
        const data = await response.json() as { schools?: School[]; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити список філій.");
        if (cancelled) return;
        const active = (data.schools ?? []).filter(school => school.isActive);
        setSchools(active);
        setSelectedSchoolId(current => active.some(school => school.id === current)
          ? current : active.find(school => school.kind === "main")?.id ?? active[0]?.id ?? "");
      } catch (cause) {
        if (!cancelled) setSchoolError(cause instanceof Error ? cause.message : "Не вдалося завантажити список філій.");
      } finally {
        if (!cancelled) setSchoolsLoading(false);
      }
    }
    void loadSchools();
    return () => { cancelled = true; };
  }, [organizationId]);

  const selectedSchool = useMemo(
    () => schools.find(school => school.id === selectedSchoolId) ?? null,
    [schools, selectedSchoolId],
  );

  return (
    <div className="schedule-settings">
      <div className="schedule-settings-toolbar">
        <div
          role="tablist"
          aria-label="Розділи розкладу"
          className="schedule-tabs"
        >
          {tabs.map(tab => (
            <button
              key={tab.id}
              id={`schedule-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`schedule-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={activeTab === tab.id ? "button" : "button secondary"}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="schedule-current-organization" aria-label={`Поточна організація: ${organizationName}`}>
          <span className="schedule-current-organization-label">ПОТОЧНА ОРГАНІЗАЦІЯ</span>
          <strong title={organizationName}>{organizationName}</strong>
        </div>
        <label className="calendar-school-filter schedule-branch-switcher">
          <span>АКТИВНА ФІЛІЯ</span>
          <select
            aria-label="Вибрати школу або філію для календаря та налаштувань"
            value={selectedSchoolId}
            disabled={schoolsLoading || schools.length === 0}
            onChange={event => setSelectedSchoolId(event.target.value)}
          >
            {schools.length === 0 ? <option value="">Немає активних філій</option> : null}
            {schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
        </label>
      </div>

      {schoolError ? <p role="alert" className="google-calendar-error">{schoolError}</p> : null}
      {schoolsLoading ? <p className="schedule-help">Завантажуємо філії…</p> : null}

      <section id="schedule-panel-lessons" role="tabpanel" aria-labelledby="schedule-tab-lessons" hidden={activeTab !== "lessons"}>
        <LessonsCalendarPanel activeSchoolId={selectedSchoolId} />
      </section>
      <section id="schedule-panel-instructor" role="tabpanel" aria-labelledby="schedule-tab-instructor" hidden={activeTab !== "instructor"}>
        <WeeklyScheduleEditor organizationId={organizationId} />
      </section>
      <section id="schedule-panel-school" role="tabpanel" aria-labelledby="schedule-tab-school" hidden={activeTab !== "school"}>
        {selectedSchool ? <OrganizationWeeklyScheduleEditor key={selectedSchool.id} schoolId={selectedSchool.id} schoolName={selectedSchool.name} /> : <p className="schedule-help">Спочатку створіть або активуйте філію.</p>}
      </section>
      <section id="schedule-panel-exceptions" role="tabpanel" aria-labelledby="schedule-tab-exceptions" hidden={activeTab !== "exceptions"}>
        {selectedSchool ? <OrganizationScheduleExceptionsEditor key={selectedSchool.id} schoolId={selectedSchool.id} schoolName={selectedSchool.name} /> : <p className="schedule-help">Спочатку створіть або активуйте філію.</p>}
      </section>
      <section id="schedule-panel-showcase" role="tabpanel" aria-labelledby="schedule-tab-showcase" hidden={activeTab !== "showcase"}>
        <OrganizationWeeklyScheduleEditor />
      </section>
      <section id="schedule-panel-showcase-exceptions" role="tabpanel" aria-labelledby="schedule-tab-showcase-exceptions" hidden={activeTab !== "showcase-exceptions"}>
        <OrganizationScheduleExceptionsEditor />
      </section>
    </div>
  );
}
