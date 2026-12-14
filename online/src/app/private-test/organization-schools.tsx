"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

type SchoolRow = {
  id: string;
  name: string;
  color: string;
  isActive: boolean;
  kind: "main" | "branch";
};

export function OrganizationSchools() {
  const { t } = usePreferences();
  const [schools, setSchools] = useState<SchoolRow[]>([]);
  const [mainSubname, setMainSubname] = useState("");
  const [subname, setSubname] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/organizations/schools", { cache: "no-store" });
      const result = await response.json() as { schools?: SchoolRow[]; organizationName?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "Не вдалося завантажити філії.");
      setSchools(result.schools || []);
      const orgName = result.organizationName || "";
      const mainName = result.schools?.[0]?.name || orgName;
      setMainSubname(mainName.startsWith(orgName + " — ") ? mainName.slice(orgName.length + 3) : "");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося завантажити філії.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function saveMainSubname(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/schools", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subname: mainSubname }),
      });
      const result = await response.json() as { school?: SchoolRow; error?: string };
      if (!response.ok) throw new Error(result.error || "Не вдалося оновити назву головної школи.");
      if (result.school) setSchools(current => current.map((school, index) => index === 0 ? result.school! : school));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося оновити назву головної школи.");
    } finally {
      setSaving(false);
    }
  }

  async function deactivateBranch(school: SchoolRow) {
    if (saving || !school.isActive) return;
    const schoolLabel = school.kind === "main" ? "головну школу" : "філію";
    const onlyActiveSchool = schools.filter(item => item.isActive).length === 1;
    const warning = onlyActiveSchool ? " Це єдина активна школа організації: нові заняття та заявки з віджета для всієї організації будуть тимчасово заблоковані." : "";
    if (!window.confirm(`Деактивувати ${schoolLabel} «${school.name}»? Нові заняття та заявки з віджета для неї будуть заблоковані.${warning} Історія залишиться.`)) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/schools", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId: school.id }),
      });
      const result = await response.json() as { school?: SchoolRow; error?: string };
      if (!response.ok) throw new Error(result.error || "Не вдалося деактивувати філію.");
      if (result.school) setSchools(current => current.map(item => item.id === school.id ? result.school! : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося деактивувати філію.");
    } finally {
      setSaving(false);
    }
  }

  async function activateBranch(school: SchoolRow) {
    if (saving || school.isActive) return;
    const schoolLabel = school.kind === "main" ? "головну школу" : "філію";
    if (!window.confirm(`Активувати ${schoolLabel} «${school.name}»? Вона знову зможе приймати заявки та створювати нові заняття.`)) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/schools", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId: school.id }),
      });
      const result = await response.json() as { school?: SchoolRow; error?: string };
      if (!response.ok) throw new Error(result.error || "Не вдалося активувати філію.");
      if (result.school) setSchools(current => current.map(item => item.id === school.id ? result.school! : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося активувати філію.");
    } finally {
      setSaving(false);
    }
  }

  async function addBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !subname.trim()) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizations/schools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subname: subname.trim() }),
      });
      const result = await response.json() as { school?: SchoolRow; error?: string };
      if (!response.ok) throw new Error(result.error || "Не вдалося створити філію.");
      if (result.school) setSchools(current => [...current, result.school!]);
      setSubname("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося створити філію.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel">
      <span className="eyebrow">{t("ОРГАНІЗАЦІЯ")}</span>
      <h2>{t("Головна школа та філії")}</h2>
      <p>{t("Під час створення організації головна школа створюється автоматично. Тут можна додавати філії за короткою підназвою.")}</p>
      {loading ? <p className="status muted">{t("Завантаження…")}</p> : (
        <div className="stack">
          {schools.map((school, index) => (
            <div
              key={school.id}
              className="organization-school-item"
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, padding: 14, border: "1px solid var(--border, #e5e7eb)", borderRadius: 12, marginBottom: 10, background: "var(--panel, transparent)" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: "1 1 180px" }}>
                <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 99, background: school.color, flex: "0 0 auto" }} />
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: "block", overflowWrap: "anywhere" }}>{school.name}</strong>
                  <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                    {school.kind === "main" || index === 0 ? t("Головна школа") : t("Філія")}
                    {!school.isActive ? ` · ${t("Деактивована")}` : ""}
                  </div>
                </div>
              </div>
              {true ? (
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => void (school.isActive ? deactivateBranch(school) : activateBranch(school))}
                  disabled={saving}
                  aria-label={`${t(school.isActive ? (school.kind === "main" ? "Деактивувати головну школу" : "Деактивувати філію") : (school.kind === "main" ? "Активувати головну школу" : "Активувати філію"))} ${school.name}`}
                  style={{ flex: "0 0 auto", whiteSpace: "nowrap", marginLeft: "auto" }}
                >
                  {t(school.isActive ? (school.kind === "main" ? "Деактивувати головну школу" : "Деактивувати філію") : (school.kind === "main" ? "Активувати головну школу" : "Активувати філію"))}
                </button>
              ) : null}
            </div>
          ))}
          {schools.length === 0 ? <p className="status muted">{t("Школу ще не створено. Оновіть сторінку або зверніться до підтримки.")}</p> : null}
        </div>
      )}
      {schools.length > 1 ? (
        <form onSubmit={saveMainSubname} style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap", marginTop: 16 }}>
          <label style={{ flex: "1 1 220px" }}>
            <span className="field-label">{t("Підназва головної школи (необов'язково)")}</span>
            <input className="field-control" value={mainSubname} onChange={event => setMainSubname(event.target.value)} maxLength={100} placeholder={t("Наприклад, Головна")} disabled={saving} />
          </label>
          <button className="button secondary" type="submit" disabled={saving}>{t("Зберегти назву")}</button>
        </form>
      ) : null}
      <form onSubmit={addBranch} style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap", marginTop: 16 }}>
        <label style={{ flex: "1 1 220px" }}>
          <span className="field-label">{t("Підназва нової філії")}</span>
          <input className="field-control" value={subname} onChange={event => setSubname(event.target.value)} maxLength={100} placeholder={t("Наприклад, Центр або Лівий берег")} required disabled={saving} />
        </label>
        <button className="button" type="submit" disabled={saving || !subname.trim()}>
          {saving ? t("Створюємо…") : t("＋ Додати філію")}
        </button>
      </form>
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
    </section>
  );
}
