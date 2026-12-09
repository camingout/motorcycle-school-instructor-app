"use client";
import { signIn } from "next-auth/react";
import { usePreferences } from "../preferences-provider";

export function SignInButton() {
  const { t } = usePreferences();
  return <button className="button" onClick={() => signIn("google", { callbackUrl: "/private-test" })}>{t("Увійти через Google")}</button>;
}
