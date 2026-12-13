import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { SignOutButton } from "@/app/private-test/sign-out-button";

export default async function PersonalWorkspacePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");
  const organizations = await getAvailableOrganizationsForCurrentUser();
  const hasPersonalProfile = organizations.some((organization) => organization.organizationType === "private_instructor");
  if (!hasPersonalProfile) redirect("/private-test");
  const schoolsCount = organizations.filter((organization) => organization.organizationType === "school").length;
  const hasOwnedSchool = organizations.some((organization) => organization.organizationType === "school" && organization.role === "owner");

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">ОСОБИСТИЙ ПРОФІЛЬ ІНСТРУКТОРА</span>
        <h1>Ваш особистий робочий простір</h1>
        <p>Особисті заняття та календар ведуться в Android-застосунку Instructor Pro. Ваші особисті дані зберігаються окремо від даних мотошкіл.</p>
        {schoolsCount > 0 ? <p>У вас також є доступ до {schoolsCount} мотошкіл. Їхні заняття синхронізуються окремо від особистих.</p> : null}
        <div className="status"><span className="dot" /> Особистий профіль активний</div>
        {hasOwnedSchool
          ? <p>Ви вже створили власну мотошколу. Другу мотошколу з цього акаунта створити не можна.</p>
          : <a className="button" href="/onboarding/create-school">Створити власну мотошколу</a>}
        {organizations.length > 1 ? <p><a className="text-link" href="/private-test/switch-organization">Перемкнути робоче середовище</a></p> : null}
        <p>Особисті дані та профіль інструктора залишаються окремими від даних мотошколи.</p>
        <SignOutButton />
      </section>
    </main>
  );
}
