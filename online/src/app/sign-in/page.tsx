import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { SignInButton } from "./sign-in-button";

export default async function SignInPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.email) redirect("/private-test");
  return <main className="shell narrow"><a className="back" href="/">← Instructor Pro</a><section className="panel"><span className="eyebrow">PRIVATE ACCESS</span><h1>Вхід інструктора</h1><p>Тестова зона доступна лише авторизованому Google-акаунту, який дозволено адміністратором.</p><SignInButton /></section></main>;
}
