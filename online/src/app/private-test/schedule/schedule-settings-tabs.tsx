"use client";

import { useState, type KeyboardEvent } from "react";
import { LessonsCalendarPanel } from "./lessons-calendar-panel";
import { BookingRequestsPanel } from "./booking-requests-panel";
import { LessonTimeChangeNotificationsPanel } from "./lesson-time-change-notifications-panel";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";
import { OrganizationWeeklyScheduleEditor } from "./organization-weekly-schedule-editor";
import { OrganizationScheduleExceptionsEditor } from "./organization-schedule-exceptions-editor";
import { useSchoolContext } from "../school-context-provider";

const tabs = [
  { id: "lessons", label: "Заняття" },
  { id: "instructor", label: "Графік інструктора" },
  { id: "school", label: "Графік філії" },
  { id: "exceptions", label: "Особливі дні філії" },
] as const;

export function ScheduleSettingsTabs({
  organizationId,
}: {
  organizationId: string;
}) {
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["id"]>("lessons");
  const { schools, selectedSchoolId, setSelectedSchoolId, selectedSchool, loading: schoolsLoading, error: schoolError } = useSchoolContext();

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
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
    document.getElementById(`schedule-tab-${nextTab.id}`)?.focus();
  }

  return (
    <div className="schedule-settings">
      <div className="schedule-settings-toolbar">
        <div role="tablist" aria-label="Розділи розкладу" className="schedule-tabs" onKeyDown={handleTabKeyDown}>
          {tabs.map(tab => (
            <button
              key={tab.id}
              id={`schedule-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              tabIndex={activeTab === tab.id ? 0 : -1}
              aria-controls={`schedule-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={activeTab === tab.id ? "button" : "button secondary"}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <label className="schedule-branch-switcher">
          <span>АКТИВНА ФІЛІЯ</span>
          <select
            aria-label="Активна філія"
            value={selectedSchoolId}
            disabled={schoolsLoading || schools.length === 0}
            onChange={event => setSelectedSchoolId(event.target.value)}
          >
            {schools.length === 0 ? <option value="">{schoolsLoading ? "Завантаження…" : "Немає доступних філій"}</option> : null}
            {schools.map(school => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
        </label>
        <div className="schedule-notification-controls">
          <BookingRequestsPanel />
          <LessonTimeChangeNotificationsPanel />
        </div>
      </div>

      {schoolError ? <p role="alert" className="google-calendar-error">{schoolError}</p> : null}
      {schoolsLoading ? <p className="schedule-help">Завантажуємо філії…</p> : null}

      <section id="schedule-panel-lessons" role="tabpanel" tabIndex={0} aria-labelledby="schedule-tab-lessons" hidden={activeTab !== "lessons"}>
        <LessonsCalendarPanel key={selectedSchoolId} activeSchoolId={selectedSchoolId} />
      </section>
      <section id="schedule-panel-instructor" role="tabpanel" tabIndex={0} aria-labelledby="schedule-tab-instructor" hidden={activeTab !== "instructor"}>
        <WeeklyScheduleEditor organizationId={organizationId} />
      </section>
      <section id="schedule-panel-school" role="tabpanel" tabIndex={0} aria-labelledby="schedule-tab-school" hidden={activeTab !== "school"}>
        {selectedSchool ? <OrganizationWeeklyScheduleEditor key={selectedSchool.id} schoolId={selectedSchool.id} schoolName={selectedSchool.name} /> : <p className="schedule-help">Спочатку створіть або активуйте філію.</p>}
      </section>
      <section id="schedule-panel-exceptions" role="tabpanel" tabIndex={0} aria-labelledby="schedule-tab-exceptions" hidden={activeTab !== "exceptions"}>
        {selectedSchool ? <OrganizationScheduleExceptionsEditor key={selectedSchool.id} schoolId={selectedSchool.id} schoolName={selectedSchool.name} /> : <p className="schedule-help">Спочатку створіть або активуйте філію.</p>}
      </section>
    </div>
  );
}
