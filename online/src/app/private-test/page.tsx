import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { SignOutButton } from "./sign-out-button";

export default async function PrivateTestPage() {
  const session = await getServerSession(authOptions);
  const allowed = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!session?.user?.email || session.user.email.toLowerCase() !== allowed) redirect("/sign-in");
  return <main className="shell narrow"><a className="back" href="/">← Instructor Pro</a><section className="panel"><span className="eyebrow">PRIVATE TEST AREA</span><h1>Тестування зв’язку</h1><p>Авторизовано як <strong>{session.user.email}</strong>.</p><p>Це приватна зона для перевірки обміну даними між Android-застосунком і сервером. Реальні дані учнів тут поки не зберігаються.</p><div className="status"><span className="dot" /> Авторизація Google активна</div><a className="button" href="/private-test/schedule">Налаштувати графік роботи</a><div><SignOutButton /></div></section></main>;
}
