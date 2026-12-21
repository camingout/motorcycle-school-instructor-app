"use client";

import { useCallback, useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

type Invitation = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  status: "pending" | "accepted" | "expired";
};

export function OrganizationInvitations({ actorRole }: { actorRole: "owner" | "admin" }) {
  const { t } = usePreferences();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"instructor" | "admin">("instructor");
  const [invitePath, setInvitePath] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadInvitations = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/organizations/invites", { cache: "no-store" });
      const result = await response.json() as { invitations?: Invitation[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося завантажити запрошення.");
      setInvitations(result.invitations ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void loadInvitations(); }, [loadInvitations]);
  useEffect(() => {
    if (actorRole === "admin") setRole("instructor");
  }, [actorRole]);

  async function createInvitation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !email.trim()) return;
    setIsSaving(true);
    setError("");
    setInvitePath("");
    try {
      const response = await fetch("/api/organizations/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const result = await response.json() as { invitePath?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося створити запрошення.");
      setInvitePath(result.invitePath ?? "");
      setEmail("");
      await loadInvitations();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    } finally {
      setIsSaving(false);
    }
  }

  async function revokeInvitation(invite: Invitation) {
    if (!window.confirm(t("Відкликати запрошення для " + invite.email + " (" + t(invite.role) + ")? Посилання більше не працюватиме."))) return;
    setError("");
    try {
      const response = await fetch(`/api/organizations/invites/${invite.id}`, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося відкликати запрошення.");
      setInvitations((current) => current.map((item) => item.id === invite.id
        ? { ...item, status: "expired", expiresAt: new Date().toISOString() }
        : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Сталася невідома помилка.");
    }
  }

  return (
    <section className="panel organization-panel organization-invitations-panel">
      <span className="eyebrow">{t("КОМАНДА")}</span>
      <h1>{t("Запросити учасника")}</h1>
      <p>{t("Запрошення діє 7 днів. Надішліть отримане посилання людині на вказану email-адресу.")}</p>
      <form onSubmit={createInvitation}>
        <label className="field-label" htmlFor="invite-email">{t("Email учасника")}</label>
        <input
          id="invite-email"
          className="field-control"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={254}
          required
          disabled={isSaving}
        />
        <label className="field-label" htmlFor="invite-role">{t("Роль")}</label>
        <select
          id="invite-role"
          className="field-control"
          value={role}
          onChange={(event) => setRole(event.target.value as "instructor" | "admin")}
          disabled={isSaving}
        >
          <option value="instructor">{t("Інструктор")}</option>
          {actorRole === "owner" ? <option value="admin">{t("Адміністратор")}</option> : null}
        </select>
        <button className="button" type="submit" disabled={isSaving || !email.trim()}>
          {isSaving ? t("Створюємо…") : t("Створити запрошення")}
        </button>
      </form>
      {invitePath ? (
        <div className="status">
          <p>{t("Запрошення створено. Посилання доступне для копіювання:")}</p>
          <code>{invitePath}</code>
          <button className="button secondary" type="button" onClick={() => void navigator.clipboard.writeText(new URL(invitePath, window.location.origin).toString())}>
            {t("Скопіювати посилання")}
          </button>
        </div>
      ) : null}
      {error ? <p role="alert" className="status muted">{t(error)}</p> : null}
      <h2>{t("Історія запрошень")}</h2>
      {isLoading ? <p>{t("Завантаження…")}</p> : invitations.length === 0 ? <p>{t("Запрошень поки немає.")}</p> : (
        <ul className="organization-invitation-list">
          {invitations.map((invite) => (
            <li className="organization-invitation-item" key={invite.id}>
              <strong>{invite.email}</strong>
              {" · "}{t(invite.role)}
              {" · "}{t(invite.status)}
              {invite.status === "pending" && (actorRole === "owner" || invite.role === "instructor") ? (
                <button className="text-link" type="button" onClick={() => void revokeInvitation(invite)}>
                  {t("Відкликати")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
