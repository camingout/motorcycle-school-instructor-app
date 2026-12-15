import type { Metadata } from "next";
import DownloadClient from "./download-client";
import { getAndroidReleases } from "./release-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Завантажити Android-застосунок | Motoinstructor.app",
  description: "Завантажте Instructor Pro для Android — робочий інструмент мотоінструктора для розкладу, учнів, занять та оплат.",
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
