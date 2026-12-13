import { redirect } from "next/navigation";
import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { SignOutButton } from "@/app/private-test/sign-out-button";

export default async function InstructorWorkspacePage() {
  const organizations = await getAvailableOrganizationsForCurrentUser();
  const schools = organizations.filter((organization) => organization.role === "instructor" && organization.organizationType === "school");
  if (schools.length === 0) redirect("/private-test");
  return <main className="workspace-page"><div className="workspace-container instructor-workspace-container">
    <section className="workspace-welcome instructor-welcome"><div><span className="workspace-eyebrow">РОБОЧИЙ ПРОСТІР ІНСТРУКТОРА</span><h1>Ваші заняття — у смартфоні</h1><p>Ви приєднані до мотошколи як інструктор. Адміністрація призначає заняття, а ви працюєте з ними в Android-застосунку Instructor Pro.</p></div><div className="instructor-app-mark" aria-hidden="true">IP</div></section>
    <section className="instructor-mobile-card"><div className="instructor-mobile-icon" aria-hidden="true">↗</div><div><span className="workspace-eyebrow">ANDROID ЗАСТОСУНОК</span><h2>Ваш основний робочий інструмент</h2><p>Переглядайте призначені заняття, ведіть роботу з учнями та відмічайте результати безпосередньо в застосунку. Увійдіть тим самим Google-акаунтом, на який отримали запрошення.</p></div></section>
    <section className="workspace-section-heading instructor-schools-heading"><div><span className="workspace-eyebrow">ВАШ ДОСТУП</span><h2>Мотошколи</h2></div>{organizations.length > 1 ? <a className="workspace-text-link" href="/private-test/switch-organization">Перемкнути середовище →</a> : null}</section>
    <section className="instructor-school-list">{schools.map(school => <div className="instructor-school-item" key={school.organizationId}><span className="instructor-school-avatar" aria-hidden="true">{school.organizationName.slice(0,1).toUpperCase()}</span><div><strong>{school.organizationName}</strong><span>Запрошений інструктор · Доступ активний</span></div><span className="instructor-access-status">Активно</span></div>)}</section>
    <footer className="workspace-instructor-footer"><p>У вебверсії немає доступу до шкільного календаря, довідника учнів або керування заняттями. Ці можливості доступні в Android-застосунку відповідно до призначених прав.</p><SignOutButton /></footer>
  </div></main>;
}
