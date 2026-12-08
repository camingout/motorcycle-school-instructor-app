import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getAvailableOrganizationsForCurrentUser } from "@/lib/organization-context";
import { SignInButton } from "./sign-in-button";

const SIGN_IN_ERROR_MESSAGES: Record<string, string> = {
  AccessDenied:
    "Вхід через цей Google-акаунт відхилено. Переконайтеся, що email підтверджено в Google, і спробуйте ще раз.",
  OAuthSignin: "Не вдалося розпочати авторизацію через Google. Спробуйте ще раз.",
  OAuthCallback: "Не вдалося завершити вхід через Google. Спробуйте ще раз.",
  OAuthAccountNotLinked: "Цей email уже прив’язано до іншого облікового запису.",
  Configuration: "Авторизацію через Google на сервері не налаштовано належним чином.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string | string[] }>;
}) {
  const session = await getServerSession(authOptions);
  let hasActiveOrganization = false;
  let lookupFailed = false;

  if (session?.user?.id) {
    try {
      const organizations = await getAvailableOrganizationsForCurrentUser();
      hasActiveOrganization = organizations.length > 0;
    } catch (error) {
      lookupFailed = true;
      console.error("Failed to load user organizations on sign-in page", error);
    }
  }

  if (hasActiveOrganization) {
    redirect("/private-test");
  }

  const params = searchParams ? await searchParams : undefined;
  const rawError = Array.isArray(params?.error) ? params.error[0] : params?.error;
  const errorMessage = rawError
    ? (SIGN_IN_ERROR_MESSAGES[rawError] ?? "Не вдалося виконати вхід через Google. Спробуйте ще раз.")
    : lookupFailed
      ? "Сервер тимчасово не може перевірити ваш робочий простір. Спробуйте ще раз трохи згодом."
      : session?.user?.email
        ? "Сесію Google знайдено, але активний робочий простір не знайдено. Увійдіть повторно."
        : null;

  return (
    <main className="shell narrow">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="panel">
        <span className="eyebrow">INSTRUCTOR PRO</span>
        <h1>Вхід або реєстрація</h1>
        <p>Увійдіть через Google або створіть новий обліковий запис. Після реєстрації для вас буде створено робочий простір інструктора.</p>
        {errorMessage ? <p role="alert" className="status muted">{errorMessage}</p> : null}
        <SignInButton />
      </section>
    </main>
  );
}
