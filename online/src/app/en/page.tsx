import type { Metadata } from "next";
import EnglishHomeClient from "./english-home-client";

export const metadata: Metadata = {
  title: "Motorcycle Instructor App & Motorcycle School Software | Motoinstructor.app",
  description: "An Android app for motorcycle instructors and a management workspace for motorcycle schools. Plan lessons, manage students, track payments and accept online bookings.",
  alternates: {
    canonical: "https://motoinstructor.app/en",
    languages: { uk: "https://motoinstructor.app/", en: "https://motoinstructor.app/en" },
  },
  openGraph: {
    title: "Motoinstructor.app — Motorcycle Instructor App",
    description: "A practical workspace for motorcycle instructors and motorcycle schools.",
    url: "https://motoinstructor.app/en",
    siteName: "Motoinstructor.app",
    locale: "en_US",
    type: "website",
  },
};

export default function EnglishHomePage() {
  return <EnglishHomeClient />;
}
