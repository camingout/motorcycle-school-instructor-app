"use client";

import { useState } from "react";
import { LessonsCalendarPanel } from "./lessons-calendar-panel";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";
import { OrganizationWeeklyScheduleEditor } from "./organization-weekly-schedule-editor";
import { OrganizationScheduleExceptionsEditor } from "./organization-schedule-exceptions-editor";

const tabs = [
  { id: "lessons", label: "Заняття" },
  { id: "instructor", label: "Графік інструктора" },
  { id: "school", label: "Графік мотошколи" },
  { id: "exceptions", label: "Особливі дні" },
] as const;

export function ScheduleSettingsTabs({ organizationId }: { organizationId: string }) {
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["id"]>("lessons");

  return (
    <div className="schedule-settings">
      <div role="tablist" aria-label="Розділи розкладу" className="schedule-tabs"
        style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 20, borderBottom: "1px solid var(--border, #ddd)", paddingBottom: 12 }}>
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

      <section id="schedule-panel-lessons" role="tabpanel" aria-labelledby="schedule-tab-lessons" hidden={activeTab !== "lessons"}>
        <LessonsCalendarPanel />
      </section>
      <section id="schedule-panel-instructor" role="tabpanel" aria-labelledby="schedule-tab-instructor" hidden={activeTab !== "instructor"}>
        <WeeklyScheduleEditor organizationId={organizationId} />
      </section>
      <section id="schedule-panel-school" role="tabpanel" aria-labelledby="schedule-tab-school" hidden={activeTab !== "school"}>
        <OrganizationWeeklyScheduleEditor />
      </section>
      <section id="schedule-panel-exceptions" role="tabpanel" aria-labelledby="schedule-tab-exceptions" hidden={activeTab !== "exceptions"}>
        <OrganizationScheduleExceptionsEditor />
      </section>
    </div>
  );
}
