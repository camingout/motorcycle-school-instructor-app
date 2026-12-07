"use client";
import { signIn } from "next-auth/react";

export function SignInButton() {
  return <button className="button" onClick={() => signIn("google", { callbackUrl: "/private-test" })}>Увійти через Google</button>;
}
