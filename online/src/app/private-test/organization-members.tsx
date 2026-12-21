"use client";

import { useCallback, useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

type Member = {
  id: string;
  email: string;
  fullName: string | null;
  role: "owner" | "admin" | "instructor";
  status: "active" | "suspended" | "left" | "invited";
  joinedAt: string | null;
  instructorId: string | null;
  isCurrentUser: boolean;
};
type Draft = { role: "admin" | "instructor"; status: "active" | "suspended" };
type SchoolAssignment = { id: string; name: string; assigned: boolean };

export function OrganizationMembers({ actorRole }: { actorRole: "owner" | "admin" }) {
  const { t } = usePreferences();
  const [members, setMembers] = useState<Member[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [expandedSchoolsId, setExpandedSchoolsId] = useState("");
  const [schoolAssignments, setSchoolAssignments] = useState<Record<string, SchoolAssignment[]>>({});
  const [loadingSchoolsId, setLoadingSchoolsId] = useState("");

  const loadMembers = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/organizations/members", { cache: "no-store" });
      const result = await response.json() as { members?: Member[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося завантажити учасників.");
      const nextMembers = (result.members ?? []).filter((member) => member.status !== "left");
      setMembers(nextMembers);
      setDrafts(Object.fromEntries(nextMembers.map((member) => [member.id, {
        role: member.role === "owner" ? "admin" : member.role,
        status: member.status === "suspended" ? "suspended" : "active",
      }])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void loadMembers(); }, [loadMembers]);

  function updateDraft(memberId: string, patch: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [memberId]: { ...current[memberId], ...patch },
    }));
  }

  async function leaveOrganization(member: Member) {
    if (!member.isCurrentUser || member.role === "owner" || savingId) return;
    const confirmed = window.confirm(t("Ви справді хочете вийти з цієї мотошколи? Доступ до її учнів і занять буде припинено."));
    if (!confirmed) return;
    setSavingId(member.id);
    setError("");
    try {
      const response = await fetch(`/api/organizations/members/${member.id}`, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося вийти з мотошколи.");
      window.location.assign("/private-test/organizations");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
      setSavingId("");
    }
  }

  async function toggleSchoolAssignments(member: Member) {
    if (expandedSchoolsId === member.id) {
      setExpandedSchoolsId("");
      return;
    }
    setExpandedSchoolsId(member.id);
    if (schoolAssignments[member.id]) return;
    setLoadingSchoolsId(member.id);
    setError("");
    try {
      const response = await fetch(`/api/organizations/members/${member.id}/schools`, { cache: "no-store" });
      const result = await response.json() as { schools?: SchoolAssignment[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося завантажити призначення мотошкіл.");
      setSchoolAssignments((current) => ({ ...current, [member.id]: result.schools ?? [] }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
      setExpandedSchoolsId("");
    } finally {
      setLoadingSchoolsId("");
    }
  }

  function toggleAssignedSchool(memberId: string, schoolId: string, assigned: boolean) {
    setSchoolAssignments((current) => ({
      ...current,
      [memberId]: (current[memberId] ?? []).map((school) =>
        school.id === schoolId ? { ...school, assigned } : school
      ),
    }));
  }

  async function saveSchoolAssignments(member: Member) {
    const assignments = schoolAssignments[member.id] ?? [];
    setSavingId(member.id);
    setError("");
    try {
      const response = await fetch(`/api/organizations/members/${member.id}/schools`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolIds: assignments.filter((school) => school.assigned).map((school) => school.id) }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти призначення мотошкіл.");
      setExpandedSchoolsId("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setSavingId("");
    }
  }

  async function removeMember(member: Member) {
    if (actorRole !== "owner" || member.isCurrentUser || member.role === "owner" || member.status === "left" || savingId) return;
    const confirmed = window.confirm(t(`Видалити ${member.fullName || member.email} зі складу цієї мотошколи? Доступ буде припинено, історичні заняття та дані залишаться.`));
    if (!confirmed) return;
    setSavingId(member.id);
    setError("");
    try {
      const response = await fetch(`/api/organizations/members/${member.id}`, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося видалити учасника.");
      setMembers((current) => current.filter((item) => item.id !== member.id));
      setDrafts((current) => {
        const next = { ...current };
        delete next[member.id];
        return next;
      });
      setSchoolAssignments((current) => {
        const next = { ...current };
        delete next[member.id];
        return next;
      });
      if (expandedSchoolsId === member.id) setExpandedSchoolsId("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setSavingId("");
    }
  }

  async function saveMember(member: Member) {
    const draft = drafts[member.id];
    if (!draft || member.status === "left" || savingId) return;
    setSavingId(member.id);
    setError("");
    try {
      const response = await fetch(`/api/organizations/members/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти учасника.");
      await loadMembers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setSavingId("");
    }
  }

  return (
    <section className="panel organization-panel organization-members-panel">
      <span className="eyebrow">{t("КОМАНДА")}</span>
      <h1>{t("Учасники мотошколи")}</h1>
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
      {isLoading ? <p>{t("Завантаження…")}</p> : members.length === 0 ? <p>{t("Учасників поки немає.")}</p> : (
        <ul className="organization-member-list">
          {members.map((member) => {
            const draft = drafts[member.id];
            const editable = !member.isCurrentUser && member.role !== "owner" &&
              (member.status === "active" || member.status === "suspended") &&
              (actorRole === "owner" || member.role === "instructor");
            const changed = draft && (draft.role !== member.role || draft.status !== member.status);
            return (
              <li className="organization-member-card" key={member.id}>
                <div>
                  <strong>{member.fullName || member.email}</strong>
                  <div>{member.email} · {t(member.role)} · {t(member.status)}</div>
                </div>
                {member.isCurrentUser && member.role !== "owner" && member.status === "active" ? (
                  <button className="button secondary" type="button"
                    onClick={() => void leaveOrganization(member)} disabled={savingId === member.id}>
                    {savingId === member.id ? t("Виходимо…") : t("Вийти з мотошколи")}
                  </button>
                ) : null}
                {member.role === "instructor" && member.status === "active" && member.instructorId ? (
                  <div>
                    <button className="button secondary" type="button"
                      onClick={() => void toggleSchoolAssignments(member)}
                      disabled={savingId === member.id || loadingSchoolsId === member.id}>
                      {loadingSchoolsId === member.id ? t("Завантаження…") : expandedSchoolsId === member.id ? t("Сховати мотошколи") : t("Призначити мотошколи")}
                    </button>
                    {expandedSchoolsId === member.id ? (
                      <div className="panel organization-assignment-panel">
                        <p>{t("Інструктор бачитиме в Android лише призначені йому мотошколи.")}</p>
                        {(schoolAssignments[member.id] ?? []).map((school) => (
                          <label key={school.id} className="field-label">
                            <input type="checkbox" checked={school.assigned}
                              onChange={(event) => toggleAssignedSchool(member.id, school.id, event.target.checked)}
                              disabled={savingId === member.id} />
                            {school.name}
                          </label>
                        ))}
                        <button className="button" type="button" onClick={() => void saveSchoolAssignments(member)}
                          disabled={savingId === member.id}>
                          {savingId === member.id ? t("Зберігаємо…") : t("Зберегти мотошколи")}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {editable && draft && (member.status === "active" || member.status === "suspended") ? (
                  <div>
                    <label className="field-label" htmlFor={`member-role-${member.id}`}>{t("Роль")}</label>
                    <select
                      id={`member-role-${member.id}`}
                      className="field-control"
                      value={draft.role}
                      onChange={(event) => updateDraft(member.id, { role: event.target.value as Draft["role"] })}
                      disabled={savingId === member.id}
                    >
                      <option value="instructor">{t("Інструктор")}</option>
                      {actorRole === "owner" ? <option value="admin">{t("Адміністратор")}</option> : null}
                    </select>
                    <label className="field-label" htmlFor={`member-status-${member.id}`}>{t("Статус")}</label>
                    <select
                      id={`member-status-${member.id}`}
                      className="field-control"
                      value={draft.status}
                      onChange={(event) => updateDraft(member.id, { status: event.target.value as Draft["status"] })}
                      disabled={savingId === member.id}
                    >
                      <option value="active">{t("Активний")}</option>
                      <option value="suspended">{t("Призупинений")}</option>
                    </select>
                    <button className="button secondary" type="button" onClick={() => void saveMember(member)} disabled={!changed || savingId === member.id}>
                      {savingId === member.id ? t("Зберігаємо…") : t("Зберегти")}
                    </button>
                    {actorRole === "owner" ? (
                      <button className="button danger" type="button" onClick={() => void removeMember(member)}
                        disabled={savingId === member.id}>
                        {savingId === member.id ? t("Виконуємо…") : t("Видалити зі школи")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
