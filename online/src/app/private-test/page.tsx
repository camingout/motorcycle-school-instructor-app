import { redirect } from "next/navigation";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { SignOutButton } from "./sign-out-button";

export default async function PrivateTestPage() {
  const context = await getCurrentOrganizationContext();
  if (!context) redirect("/sign-in");

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">PRIVATE TEST AREA</span>
        <h1>Тестування зв’язку</h1>
        <p>Авторизовано як <strong>{context.email}</strong>.</p>
        <p>Організація: <strong>{context.organizationName}</strong> · роль: <strong>{context.role}</strong>.</p>
        <p>Це приватна зона для перевірки обміну даними між Android-застосунком і сервером. Реальні дані учнів тут поки не зберігаються.</p>
        <div className="status"><span className="dot" /> Активне членство підтверджено сервером</div>
        <a className="button" href="/private-test/schedule">Налаштувати графік роботи</a>
        <div><SignOutButton /></div>
      </section>
    </main>
  );
}
