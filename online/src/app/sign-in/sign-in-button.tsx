"use client";
import { signIn } from "next-auth/react";
import { usePreferences } from "../preferences-provider";

export function SignInButton({ callbackUrl = "/private-test" }: { callbackUrl?: string }) {
  const { t } = usePreferences();
  return <button className="button" onClick={() => signIn("google", { callbackUrl })}>{t("Увійти через Google")}</button>;
}
