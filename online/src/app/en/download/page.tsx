import type { Metadata } from "next";
import DownloadClient from "../../download/download-client";
import { getAndroidReleases } from "../../download/release-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Instructor Pro — Android App for Motorcycle Instructors",
  description: "Get Instructor Pro, an Android app for motorcycle instructors. Manage lesson schedules, student records, course progress and payments in one place.",
  keywords: ["motorcycle instructor app", "app for motorcycle instructors", "motorcycle lesson schedule", "student management app", "Instructor Pro"],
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
