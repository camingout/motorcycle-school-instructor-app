"use client";
import { signOut } from "next-auth/react";
import { usePreferences } from "../preferences-provider";

export function SignOutButton() {
  const { t } = usePreferences();
  return <button className="button secondary" onClick={() => signOut({ callbackUrl: "/" })}>{t("Вийти")}</button>;
}
