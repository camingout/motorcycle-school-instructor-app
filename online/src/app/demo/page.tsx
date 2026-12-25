import type { Metadata } from "next";
import { DemoWorkspace } from "./demo-workspace";
import PublicSiteHeader from "../public-site-header";

export const metadata: Metadata = {
  title: "Інтерактивне демо системи для мотошколи | Motoinstructor.app",
  description: "Спробуйте демоверсію Motoinstructor.app: перегляньте розклад занять, профілі учнів і навчальні програми мотошколи на тестових даних. Без реєстрації.",
  alternates: {
    canonical: "https://motoinstructor.app/demo",
    languages: {
      uk: "https://motoinstructor.app/demo",
      en: "https://motoinstructor.app/en/demo",
    },
  },
  openGraph: {
    title: "Інтерактивне демо Motoinstructor.app",
    description: "Перегляньте, як працює система керування мотошколою: розклад, учні та навчальні програми.",
    url: "https://motoinstructor.app/demo",
    siteName: "Motoinstructor.app",
    locale: "uk_UA",
    type: "website",
  },
};

export default function DemoPage() {
  return <>
    <PublicSiteHeader locale="uk" currentPage="demo" />
    <DemoWorkspace />
  </>;
}
