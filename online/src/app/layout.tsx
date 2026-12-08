import type { Metadata } from "next";
import { SessionProvider } from "./session-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Instructor Pro — платформа для інструкторів та мотошкіл",
  description: "Платформа для керування навчанням водінню, інструкторів, мотошкіл та майбутнього каталогу для учнів.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uk"><body><SessionProvider>{children}</SessionProvider></body></html>;
}
