import type { Metadata } from "next";
import { SessionProvider } from "./session-provider";
import { PreferencesProvider } from "./preferences-provider";
import "./globals.css";
import "./workspace-redesign.css";
import "./booking/booking-widget.css";
/* Load semantic tokens last so legacy page styles cannot override the global theme. */
import "./design-tokens.css";
import "./marketing-home.css";

export const metadata: Metadata = {
  title: "Motoinstructor.app — застосунок для мотоінструкторів і мотошкіл",
  description: "Android-застосунок для мотоінструкторів і система для мотошкіл. Плануйте заняття, ведіть учнів, контролюйте облік та приймайте онлайн-записи.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uk"><body><PreferencesProvider><SessionProvider>{children}</SessionProvider></PreferencesProvider></body></html>;
}
