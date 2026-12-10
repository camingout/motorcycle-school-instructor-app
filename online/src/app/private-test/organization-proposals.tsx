"use client";

import { useCallback, useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

type Proposal = {
  id: string;
  instructorId: string;
  instructorName: string;
  lessonId: string;
  studentName: string;
  originalStartsAt: string;
  originalEndsAt: string;
  proposedStartsAt: string;
  proposedEndsAt: string;
  expiresAt: string;
  version: number;
  createdAt: string;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Kyiv",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function OrganizationProposals() {
  const { t } = usePreferences();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/private/instructor-calendar/proposals", { cache: "no-store" });
      const result = await response.json() as { proposals?: Proposal[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося завантажити пропозиції.");
      setProposals(result.proposals ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(proposalId: string, decision: "accept" | "reject") {
    if (savingId) return;
    setSavingId(proposalId);
    setError("");
    try {
      const response = await fetch(`/api/private/instructor-calendar/proposals/${proposalId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося обробити пропозицію.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setSavingId("");
    }
  }

  return (
    <section className="panel">
      <span className="eyebrow">{t("РОЗКЛАД")}</span>
      <h1>{t("Пропозиції перенесення")}</h1>
      <p>{t("Новий час тимчасово заблокований. Початковий запис залишається чинним, доки ви не приймете пропозицію.")}</p>
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
      {loading ? <p>{t("Завантаження…")}</p> : proposals.length === 0 ? (
        <p>{t("Активних пропозицій немає.")}</p>
      ) : (
        <ul>
          {proposals.map((proposal) => (
            <li key={proposal.id}>
              <div>
                <strong>{proposal.studentName}</strong>
                <div>{t("Інструктор")}: {proposal.instructorName}</div>
                <div>{t("Поточний час")}: {formatDate(proposal.originalStartsAt)}</div>
                <div>{t("Запропонований час")}: {formatDate(proposal.proposedStartsAt)}</div>
                <div>{t("Діє до")}: {formatDate(proposal.expiresAt)}</div>
              </div>
              <div>
                <button
                  className="button"
                  type="button"
                  onClick={() => void decide(proposal.id, "accept")}
                  disabled={savingId === proposal.id}
                >
                  {savingId === proposal.id ? t("Обробляємо…") : t("Прийняти")}
                </button>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => void decide(proposal.id, "reject")}
                  disabled={savingId === proposal.id}
                >
                  {t("Відхилити")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
