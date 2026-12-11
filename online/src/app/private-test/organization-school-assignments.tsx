"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

type Instructor = { id: string; name: string };
type School = { id: string; name: string; isMain: boolean; isActive: boolean };
type Assignment = { instructorId: string; schoolId: string };

export function OrganizationSchoolAssignments() {
  const { t } = usePreferences();
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/organizations/schools/assignments", { cache: "no-store" });
      const result = await response.json() as {
        instructors?: Instructor[]; schools?: School[]; assignments?: Assignment[]; error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Не вдалося завантажити призначення.");
      const next: Record<string, string[]> = {};
      for (const instructor of result.instructors || []) next[instructor.id] = [];
      for (const assignment of result.assignments || []) {
        next[assignment.instructorId] = [...(next[assignment.instructorId] || []), assignment.schoolId];
      }
      setInstructors(result.instructors || []);
      setSchools((result.schools || []).filter(school => school.isActive));
      setSelected(next);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося завантажити призначення.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function save(instructorId: string) {
    setSavingId(instructorId);
    setError("");
    setNotice("");
    try {
      const schoolIds = selected[instructorId] || [];
      const response = await fetch("/api/organizations/schools/assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instructorId, schoolIds }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Не вдалося зберегти призначення.");
      setNotice(t("Призначення збережено."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося зберегти призначення.");
    } finally {
      setSavingId("");
    }
  }

  return (
    <section className="panel">
      <span className="eyebrow">{t("ДОСТУП ДО ФІЛІЙ")}</span>
      <h2>{t("Призначення інструкторів")}</h2>
      <p>{t("Виберіть, у яких школах і філіях кожен інструктор може проводити заняття. Нові інструктори автоматично отримують доступ до головної школи.")}</p>
      {loading ? <p className="status muted">{t("Завантаження…")}</p> : instructors.length === 0 ? (
        <p className="status muted">{t("Активних профілів інструкторів поки немає.")}</p>
      ) : instructors.map(instructor => (
        <div key={instructor.id} className="stack" style={{ padding: "12px 0", borderBottom: "1px solid var(--border, #e5e7eb)" }}>
          <strong>{instructor.name}</strong>
          <label className="field-label" htmlFor={"schools-" + instructor.id}>{t("Доступні школи та філії")}</label>
          <select
            id={"schools-" + instructor.id}
            className="field-control"
            multiple
            size={Math.min(5, Math.max(2, schools.length))}
            value={selected[instructor.id] || []}
            disabled={savingId === instructor.id}
            onChange={event => setSelected(current => ({
              ...current,
              [instructor.id]: Array.from(event.target.selectedOptions, option => option.value),
            }))}
          >
            {schools.map(school => (
              <option key={school.id} value={school.id}>
                {school.name}{school.isMain ? " · " + t("Головна") : ""}
              </option>
            ))}
          </select>
          <button className="button secondary" type="button" disabled={savingId === instructor.id || !(selected[instructor.id] || []).length} onClick={() => void save(instructor.id)}>
            {savingId === instructor.id ? t("Зберігаємо…") : t("Зберегти доступ")}
          </button>
        </div>
      ))}
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
      {notice ? <p role="status" className="status">{notice}</p> : null}
    </section>
  );
}
