import type { Metadata } from "next";
import { SessionProvider } from "./session-provider";
import { PreferencesProvider } from "./preferences-provider";
import "./globals.css";
import "./workspace-redesign.css";
import "./booking/booking-widget.css";
/* Load semantic tokens last so legacy page styles cannot override the global theme. */
import "./design-tokens.css";

export const metadata: Metadata = {
  title: "Instructor Pro — платформа для інструкторів і фахівців",
  description: "Простий робочий простір для інструкторів і фахівців: розклад, записи, облік погодинних занять, клієнти та оплати.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uk"><body><PreferencesProvider><SessionProvider>{children}</SessionProvider></PreferencesProvider></body></html>;
}
