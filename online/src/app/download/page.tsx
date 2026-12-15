import type { Metadata } from "next";
import DownloadClient from "./download-client";
import { getAndroidReleases } from "./release-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Instructor Pro — застосунок для мотоінструктора",
  description: "Застосунок для мотоінструктора Instructor Pro: розклад занять, облік учнів і проведених уроків, прогрес навчальних курсів та оплати. Завантажити для Android.",
  keywords: ["застосунок для мотоінструктора", "додаток для мотоінструктора", "програма для мотоінструктора", "розклад занять інструктора", "облік учнів", "облік занять", "Instructor Pro"],
  alternates: {
    canonical: "https://motoinstructor.app/download/",
    languages: {
      uk: "https://motoinstructor.app/download/",
      en: "https://motoinstructor.app/en/download/",
    },
  },
};

export default async function DownloadPage() {
  const releases = await getAndroidReleases();
  return <DownloadClient locale="uk" {...releases} />;
}
