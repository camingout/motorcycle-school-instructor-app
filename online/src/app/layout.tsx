import type { Metadata } from "next";
import { SessionProvider } from "./session-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Instructor Pro — планування занять",
  description: "Instructor Pro — застосунок для інструкторів та сервіс онлайн-запису на заняття.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uk"><body><SessionProvider>{children}</SessionProvider></body></html>;
}
