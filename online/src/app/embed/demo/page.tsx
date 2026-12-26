import type { Metadata } from "next";
import { DemoWorkspace } from "@/app/demo/demo-workspace";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function DemoMonitorEmbedPage({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string }>;
}) {
  const { locale } = await searchParams;

  return <DemoWorkspace locale={locale === "en" ? "en" : "uk"} autoDemo />;
}
