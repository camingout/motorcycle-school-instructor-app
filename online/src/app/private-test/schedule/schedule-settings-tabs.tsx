"use client";

import { useState } from "react";
import { LessonsCalendarPanel } from "./lessons-calendar-panel";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";
import { OrganizationWeeklyScheduleEditor } from "./organization-weekly-schedule-editor";
import { OrganizationScheduleExceptionsEditor } from "./organization-schedule-exceptions-editor";
import { useSchoolContext } from "../school-context-provider";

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
  const { schools, selectedSchoolId, selectedSchool, loading: schoolsLoading, error: schoolError } = useSchoolContext();

  return (
    <div className="schedule-settings">
      <div className="schedule-settings-toolbar">
        <div role="tablist" aria-label="Розділи розкладу" className="schedule-tabs">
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
        <div className="schedule-current-organization" aria-label={`Активна філія: ${selectedSchool?.name ?? "не вибрана"}`}>
          <span className="schedule-current-organization-label">АКТИВНА ФІЛІЯ</span>
          <strong title={selectedSchool?.name ?? ""}>{selectedSchool?.name ?? (schoolsLoading ? "Завантаження…" : "Не вибрана")}</strong>
        </div>
      </div>

      {schoolError ? <p role="alert" className="google-calendar-error">{schoolError}</p> : null}
      {schoolsLoading ? <p className="schedule-help">Завантажуємо філії…</p> : null}

      <section id="schedule-panel-lessons" role="tabpanel" aria-labelledby="schedule-tab-lessons" hidden={activeTab !== "lessons"}>
        <LessonsCalendarPanel key={selectedSchoolId} activeSchoolId={selectedSchoolId} />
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
