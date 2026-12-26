import type { Metadata } from "next";
import { DemoWorkspace } from "@/app/demo/demo-workspace";
import DemoEmbedThemeSync from "./demo-embed-theme-sync";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function DemoMonitorEmbedPage({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string; theme?: string }>;
}) {
  const { locale, theme } = await searchParams;
  const initialTheme = theme === "dark" ? "dark" : "light";

  return (
    <>
      <DemoEmbedThemeSync initialTheme={initialTheme} locale={locale === "en" ? "en" : "uk"} />
      <DemoWorkspace locale={locale === "en" ? "en" : "uk"} autoDemo />
    </>
  );
}
