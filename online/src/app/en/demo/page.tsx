import type { Metadata } from "next";
import { DemoWorkspace } from "../../demo/demo-workspace";
import PublicSiteHeader from "../../public-site-header";

export const metadata: Metadata = {
  title: "Motorcycle School Software Demo | Motoinstructor.app",
  description: "Explore the Motoinstructor.app interactive demo. Try the lesson schedule, student records and training courses using sample data — no registration required.",
  alternates: {
    canonical: "https://motoinstructor.app/en/demo",
    languages: {
      uk: "https://motoinstructor.app/demo",
      en: "https://motoinstructor.app/en/demo",
    },
  },
  openGraph: {
    title: "Interactive Motorcycle School Software Demo | Motoinstructor.app",
    description: "Explore lesson scheduling, student management and training courses in the Motoinstructor.app demo.",
    url: "https://motoinstructor.app/en/demo",
    siteName: "Motoinstructor.app",
    locale: "en_US",
    type: "website",
  },
};

export default function EnglishDemoPage() {
  return <>
    <PublicSiteHeader locale="en" currentPage="demo" />
    <DemoWorkspace locale="en" />
  </>;
}
