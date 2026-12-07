import { redirect } from "next/navigation";
import {
  getAvailableOrganizationsForCurrentUser,
  getCurrentOrganizationContext,
} from "@/lib/organization-context";
import { OrganizationSelector } from "./organization-selector";
import { SignOutButton } from "./sign-out-button";

export default async function PrivateTestPage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  if (organizations.length === 0) redirect("/sign-in");

  const context = await getCurrentOrganizationContext();
  if (!context) {
    return <OrganizationSelector organizations={organizations} />;
  }

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">PRIVATE TEST AREA</span>
        <h1>Тестування зв’язку</h1>
        <p>Авторизовано як <strong>{context.email}</strong>.</p>
        <p>Організація: <strong>{context.organizationName}</strong> · роль: <strong>{context.role}</strong>.</p>
        {organizations.length > 1 ? (
          <a className="text-link" href="/private-test?change-organization=1">Змінити організацію</a>
        ) : null}
        <p>Це приватна зона для перевірки обміну даними між Android-застосунком і сервером. Реальні дані учнів тут поки не зберігаються.</p>
        <div className="status"><span className="dot" /> Активне членство підтверджено сервером</div>
        <a className="button" href="/private-test/schedule">Налаштувати графік роботи</a>
        <div><SignOutButton /></div>
      </section>
    </main>
  );
}
