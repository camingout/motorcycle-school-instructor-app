import type { Metadata } from "next";
import DownloadClient from "../../download/download-client";
import { getAndroidReleases } from "../../download/release-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Download Instructor Pro for Android | Motoinstructor.app",
  description: "Download Instructor Pro for Android — a daily work tool for motorcycle instructors.",
  alternates: {
    canonical: "https://motoinstructor.app/en/download/",
    languages: {
      uk: "https://motoinstructor.app/download/",
      en: "https://motoinstructor.app/en/download/",
    },
  },
};

export default async function EnglishDownloadPage() {
  const releases = await getAndroidReleases();
  return <DownloadClient locale="en" {...releases} />;
}
