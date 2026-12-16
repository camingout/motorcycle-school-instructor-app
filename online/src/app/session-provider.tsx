"use client";
import { SessionProvider as NextAuthSessionProvider } from "next-auth/react";
import { usePathname } from "next/navigation";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/demo" || pathname.startsWith("/demo/")) return children;

  return <NextAuthSessionProvider>{children}</NextAuthSessionProvider>;
}
