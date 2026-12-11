"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type ActiveSchool = {
  id: string;
  name: string;
  color: string;
  isActive: boolean;
  kind: "main" | "branch";
};

type SchoolContextValue = {
  schools: ActiveSchool[];
  selectedSchoolId: string;
  setSelectedSchoolId: (schoolId: string) => void;
  selectedSchool: ActiveSchool | null;
  loading: boolean;
  error: string;
};

const SchoolContext = createContext<SchoolContextValue | null>(null);

export function SchoolContextProvider({ organizationId, children }: { organizationId: string; children: ReactNode }) {
  const [schools, setSchools] = useState<ActiveSchool[]>([]);
  const [selectedSchoolId, setSelectedSchoolIdState] = useState("");
  const [loading, setLoading] = useState(Boolean(organizationId));
  const [error, setError] = useState("");
  const storageKey = organizationId ? `instructor_pro_active_school:v1:${organizationId}` : "";

  useEffect(() => {
    if (!organizationId) {
      setSchools([]);
      setSelectedSchoolIdState("");
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/organizations/schools", { cache: "no-store" });
        const data = await response.json() as { schools?: ActiveSchool[]; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити список філій.");
        if (cancelled) return;
        const active = (data.schools ?? []).filter(school => school.isActive);
        setSchools(active);
        let stored = "";\n        try { stored = window.localStorage.getItem(storageKey) ?? ""; } catch { /* Storage may be unavailable in private browsing. */ }
        const next = stored && active.some(school => school.id === stored)
          ? stored
          : active.find(school => school.kind === "main")?.id ?? active[0]?.id ?? "";
        setSelectedSchoolIdState(next);
        if (next) { try { window.localStorage.setItem(storageKey, next); } catch { /* Keep the in-memory selection. */ } }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Не вдалося завантажити список філій.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [organizationId, storageKey]);

  const setSelectedSchoolId = useCallback((schoolId: string) => {
    if (!schools.some(school => school.id === schoolId)) return;
    setSelectedSchoolIdState(schoolId);
    if (storageKey) { try { window.localStorage.setItem(storageKey, schoolId); } catch { /* Keep the in-memory selection. */ } }
  }, [schools, storageKey]);

  const selectedSchool = useMemo(
    () => schools.find(school => school.id === selectedSchoolId) ?? null,
    [schools, selectedSchoolId],
  );
  const value = useMemo(() => ({
    schools, selectedSchoolId, setSelectedSchoolId, selectedSchool, loading, error,
  }), [schools, selectedSchoolId, setSelectedSchoolId, selectedSchool, loading, error]);

  return <SchoolContext.Provider value={value}>{children}</SchoolContext.Provider>;
}

export function useSchoolContext() {
  const context = useContext(SchoolContext);
  if (!context) throw new Error("useSchoolContext must be used within SchoolContextProvider");
  return context;
}
