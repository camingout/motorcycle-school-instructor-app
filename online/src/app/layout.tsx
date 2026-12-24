import type { Metadata } from "next";
import { headers } from "next/headers";
import { SessionProvider } from "./session-provider";
import { PreferencesProvider } from "./preferences-provider";
import MarketingAnalytics from "./marketing-analytics";
import "./globals.css";
import "./workspace-redesign.css";
import "./booking/booking-widget.css";
/* Load semantic tokens last so legacy page styles cannot override the global theme. */
import "./design-tokens.css";
import "./marketing-home.css";

export const metadata: Metadata = {
  title: "Motoinstructor.app — застосунок для мотоінструкторів і мотошкіл",
  description: "Android-застосунок для мотоінструкторів і система для мотошкіл. Плануйте заняття, ведіть учнів, контролюйте облік та приймайте онлайн-записи.",
  alternates: {
    canonical: "https://motoinstructor.app/",
    languages: { uk: "https://motoinstructor.app/", en: "https://motoinstructor.app/en" },
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || "eTfzW9bZe3W2zXxoBLs5AuyI02iPE4VrxL95Yog0t84",
  },
  metadataBase: new URL("https://motoinstructor.app"),
  openGraph: {
    title: "Motoinstructor.app — застосунок для мотоінструкторів і мотошкіл",
    description: "Робочий інструмент мотоінструктора: розклад, учні, заняття, оплати та взаємодія з мотошколою.",
    url: "https://motoinstructor.app/",
    siteName: "Motoinstructor.app",
    locale: "uk_UA",
    type: "website",
  },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const requestHeaders = await headers();
  const locale = requestHeaders.get("x-motoinstructor-locale") === "en" ? "en" : "uk";

  return <html lang={locale}><body><PreferencesProvider><SessionProvider>{children}<MarketingAnalytics /></SessionProvider></PreferencesProvider></body></html>;
}
