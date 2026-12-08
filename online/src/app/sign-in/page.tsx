import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { SignInButton } from "./sign-in-button";

export default async function SignInPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.email) redirect("/private-test");
  return <main className="shell narrow"><a className="back" href="/">← Instructor Pro</a><section className="panel"><span className="eyebrow">INSTRUCTOR PRO</span><h1>Вхід або реєстрація</h1><p>Увійдіть через Google або створіть новий обліковий запис. Після реєстрації для вас буде створено робочий простір інструктора.</p><SignInButton /></section></main>;
}
