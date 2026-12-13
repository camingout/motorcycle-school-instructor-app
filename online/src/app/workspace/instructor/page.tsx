import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { SignOutButton } from "@/app/private-test/sign-out-button";

export default async function InstructorWorkspacePage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  const schools = organizations.filter((organization) =>
    organization.role === "instructor" && organization.organizationType === "school"
  );
  if (schools.length === 0) redirect("/private-test");

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">КАБІНЕТ ІНСТРУКТОРА</span>
        <h1>Ваш робочий інструмент — Android-застосунок</h1>
        <p>Ви приєднані до мотошколи як інструктор. Адміністрація призначає вам заняття, а вони з’являються у вашому календарі в Android-застосунку.</p>
        <div className="status"><span className="dot" /> Членство підтверджено</div>
        <h2>Ваші мотошколи</h2>
        <ul>
          {schools.map((school) => (
            <li key={school.organizationId}>
              <strong>{school.organizationName}</strong>
              <span> · Інструктор</span>
            </li>
          ))}
        </ul>
        <p>На сайті немає доступу до шкільного календаря, довідника учнів або керування заняттями. Для перегляду призначених занять і дозволених дій відкрийте Android-застосунок та увійдіть тим самим Google-акаунтом.</p>
        {organizations.length > 1 ? <p><a className="text-link" href="/private-test/switch-organization">Перемкнути робоче середовище</a></p> : null}
        <SignOutButton />
      </section>
    </main>
  );
}
