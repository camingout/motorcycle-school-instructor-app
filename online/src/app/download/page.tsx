import type { Metadata } from "next";
import DownloadClient from "./download-client";
import { getAndroidReleases } from "./release-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Instructor Pro — Android-застосунок для мотоінструктора",
  description: "Офіційний APK Instructor Pro для Android. Завантажте застосунок для мотоінструктора, щоб вести розклад, облік учнів і занять. Версія, розмір файлу та контрольна сума доступні на сторінці.",
  keywords: ["застосунок для мотоінструктора", "додаток для мотоінструктора на Android", "програма для мотоінструктора", "розклад мотоінструктора", "розклад занять інструктора", "облік учнів", "облік занять", "облік оплат", "резервне копіювання даних Android", "локальне резервне копіювання", "програма для мотошколи", "Instructor Pro"],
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
