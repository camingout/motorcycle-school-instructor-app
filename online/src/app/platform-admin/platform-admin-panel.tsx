"use client";

import { useCallback, useEffect, useState } from "react";

type Admin = { email: string; role: string; status: string; createdAt: string; revokedAt: string | null };
type AuditEvent = { actorUserId: string; targetEmail: string | null; action: string; details: Record<string, unknown>; createdAt: string };
type SchoolRequest = { id: string; email: string; status: string; requestedAt: string; approvedAt: string | null; revokedAt: string | null };
const roleLabels: Record<string, string> = { admin: "Адміністратор", support: "Підтримка", viewer: "Перегляд" };

export function PlatformAdminPanel({ role, email }: { role: string; email: string }) {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [schoolRequests, setSchoolRequests] = useState<SchoolRequest[]>([]);
  const [targetEmail, setTargetEmail] = useState("");
  const [targetRole, setTargetRole] = useState("admin");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const canManage = role === "super_admin";

  const refresh = useCallback(async () => {
    const [adminsResponse, auditResponse, requestsResponse] = await Promise.all([
      fetch("/api/platform/admins", { cache: "no-store" }),
      fetch("/api/platform/audit", { cache: "no-store" }),
      fetch("/api/platform/school-creation-requests", { cache: "no-store" }),
    ]);
    if (adminsResponse.ok) {
      const data = await adminsResponse.json();
      setAdmins(data.administrators ?? []);
    }
    if (auditResponse.ok) {
      const data = await auditResponse.json();
      setEvents(data.events ?? []);
    }
    if (requestsResponse.ok) {
      const data = await requestsResponse.json();
      setSchoolRequests(data.requests ?? []);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function approveSchoolRequest(requestId: string) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/platform/school-creation-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не вдалося підтвердити оплату");
      setMessage("Оплату підтверджено. Користувач може створити одну школу.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Помилка"); }
    finally { setBusy(false); }
  }

  async function revokeSchoolAccess(requestId: string, targetEmail: string) {
    if (!confirm(`Відкликати невикористаний дозвіл на створення школи для ${targetEmail}? Користувач не зможе створити школу за цим дозволом.`)) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/platform/school-creation-requests", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не вдалося відкликати дозвіл");
      setMessage("Дозвіл відкликано. Користувач зможе надіслати новий запит.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Помилка"); }
    finally { setBusy(false); }
  }

  async function mutate(method: "POST" | "PATCH" | "DELETE", payload: Record<string, string>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/platform/admins", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не вдалося виконати операцію");
      setMessage("Зміни збережено.");
      setTargetEmail("");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="platform-admin-panel" style={{ maxWidth: 960, margin: "40px auto", padding: 24 }}>
      <a href="/" style={{ color: "inherit" }}>← Instructor Pro</a>
      <header style={{ margin: "24px 0" }}>
        <p style={{ color: "#64748b", marginBottom: 8 }}>ЗАКРИТА СИСТЕМНА ПАНЕЛЬ</p>
        <h1 style={{ fontSize: 32, fontWeight: 700 }}>Адміністрування Instructor Pro</h1>
        <p>Вхід: <strong>{email}</strong> · Роль: <strong>{role === "super_admin" ? "Super Admin" : roleLabels[role]}</strong></p>
      </header>
      {canManage ? <section style={{ border: "1px solid #8885", borderRadius: 12, padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: 20, fontWeight: 650 }}>Надати доступ за email</h2>
        <form onSubmit={event => { event.preventDefault(); void mutate("POST", { email: targetEmail, role: targetRole }); }} style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 16 }}>
          <input aria-label="Email" type="email" required value={targetEmail} onChange={event => setTargetEmail(event.target.value)} placeholder="user@example.com" style={{ flex: "1 1 240px", padding: 12, border: "1px solid #8888", borderRadius: 8, background: "transparent", color: "inherit" }} />
          <select aria-label="Роль" value={targetRole} onChange={event => setTargetRole(event.target.value)} style={{ padding: 12, border: "1px solid #8888", borderRadius: 8, background: "transparent", color: "inherit" }}>
            <option value="admin">Адміністратор</option><option value="support">Підтримка</option><option value="viewer">Перегляд</option>
          </select>
          <button disabled={busy} type="submit" style={{ padding: "10px 18px", borderRadius: 8 }}>Надати доступ</button>
        </form>
      </section> : <p>Цей обліковий запис має доступ лише в межах своєї ролі. Керувати списком адміністраторів може тільки Super Admin.</p>}
      {message ? <p role="status" style={{ margin: "12px 0" }}>{message}</p> : null}
      <section style={{ border: "1px solid #8885", borderRadius: 12, padding: 20 }}>
        <h2 style={{ fontSize: 20, fontWeight: 650, marginBottom: 16 }}>Надані доступи</h2>
        {admins.length === 0 ? <p>Поки немає доданих адміністраторів.</p> : <div style={{ display: "grid", gap: 12 }}>
          {admins.map(admin => <div key={admin.email} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", borderBottom: "1px solid #8883", paddingBottom: 12 }}>
            <div><strong>{admin.email}</strong><div style={{ color: "#64748b", fontSize: 14 }}>{roleLabels[admin.role] ?? admin.role} · {admin.status === "active" ? "Активний" : "Відкликаний"}</div></div>
            {canManage && admin.status === "active" ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select aria-label={`Роль для ${admin.email}`} value={admin.role} onChange={event => void mutate("PATCH", { email: admin.email, role: event.target.value })} style={{ padding: 8, borderRadius: 8, background: "transparent", color: "inherit" }}>
                <option value="admin">Адміністратор</option><option value="support">Підтримка</option><option value="viewer">Перегляд</option>
              </select>
              <button disabled={busy} type="button" onClick={() => { if (confirm(`Відкликати доступ для ${admin.email}?`)) void mutate("DELETE", { email: admin.email }); }} className="danger" style={{ padding: "8px 12px", borderRadius: 8 }}>Відкликати</button>
            </div> : null}
          </div>)}
        </div>}
      </section>
      {canManage ? <section style={{ border: "1px solid #8885", borderRadius: 12, padding: 20, marginTop: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><h2 style={{ fontSize: 20, fontWeight: 650, marginBottom: 16 }}>Запити на створення школи · підтвердження оплати</h2><button type="button" disabled={busy} onClick={() => void refresh()} style={{ padding: "8px 12px", borderRadius: 8 }}>Оновити список</button></div>
        {schoolRequests.length === 0 ? <p>Нових запитів немає.</p> : <div style={{ display: "grid", gap: 12 }}>
          {schoolRequests.map(request => <div key={request.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", borderBottom: "1px solid #8883", paddingBottom: 12 }}>
            <div><strong>{request.email}</strong><div style={{ color: "#64748b", fontSize: 14 }}>Запит: {new Date(request.requestedAt).toLocaleString("uk-UA")} · Статус: {request.status === "pending" ? "Очікує підтвердження оплати" : request.status === "approved" ? "Оплату підтверджено" : request.status === "revoked" ? "Дозвіл відкликано" : "Дозвіл використано"}</div></div>
            {request.status === "pending" ? <button type="button" disabled={busy} onClick={() => { if (confirm(`Підтвердити отримання разової оплати від ${request.email}?`)) void approveSchoolRequest(request.id); }} style={{ padding: "9px 14px", borderRadius: 8 }}>Оплату отримано ✓</button> : null}
            {request.status === "approved" ? <button type="button" disabled={busy} onClick={() => void revokeSchoolAccess(request.id, request.email)} className="danger" style={{ padding: "9px 14px", borderRadius: 8 }}>Відкликати дозвіл</button> : null}
          </div>)}
        </div>}
      </section> : null}
      <section style={{ border: "1px solid #8885", borderRadius: 12, padding: 20, marginTop: 24 }}>
        <h2 style={{ fontSize: 20, fontWeight: 650, marginBottom: 16 }}>Журнал адміністративних дій</h2>
        {events.length === 0 ? <p>Записів поки немає.</p> : <div style={{ display: "grid", gap: 10 }}>{events.map((event, index) => <div key={`${event.createdAt}-${index}`} style={{ borderBottom: "1px solid #8883", paddingBottom: 8 }}><strong>{event.action}</strong> · {event.targetEmail ?? "—"}<div style={{ color: "#64748b", fontSize: 13 }}>{new Date(event.createdAt).toLocaleString("uk-UA")}</div></div>)}</div>}
      </section>
      <p style={{ color: "#64748b", fontSize: 13, marginTop: 20 }}>Доступ до цієї панелі не надає прав у школах. Призначення ролей перевіряється сервером.</p>
    </main>
  );
}
