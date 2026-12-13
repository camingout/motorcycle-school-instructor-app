import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { CreateSchoolForm } from "./create-school-form";

export default async function CreateSchoolPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in?intent=create-school");
  return (
    <main className="shell narrow">
      <a className="back" href="/workspace/personal">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">INSTRUCTOR PRO · НОВИЙ РОБОЧИЙ ПРОСТІР</span>
        <h1>Створення мотошколи</h1>
        <p>Назвіть мотошколу. Після створення ви станете її власником і зможете налаштувати команду, учнів, навчальні програми та розклад.</p>
        <CreateSchoolForm />
      </section>
    </main>
  );
}
