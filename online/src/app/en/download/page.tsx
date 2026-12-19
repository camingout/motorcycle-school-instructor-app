import type { Metadata } from "next";
import DownloadClient from "../../download/download-client";
import { getAndroidReleases } from "../../download/release-data";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Instructor Pro — Android App for Motorcycle Instructors",
  description: "Download the official Instructor Pro APK for Android. Get the motorcycle instructor app for lesson scheduling and student records, with release details and a file checksum on this page.",
  keywords: ["motorcycle instructor app", "Android app for motorcycle instructors", "motorcycle instructor software", "motorcycle lesson schedule", "student management app", "lesson tracking", "Instructor Pro"],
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
