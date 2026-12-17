import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicSchoolPage from "./public-school-page";
import { getPublicSchoolProfile } from "@/lib/public-school-profile";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getPublicSchoolProfile(slug);
  if (!profile) return { title: "Сторінку школи не знайдено" };

  const description = profile.school.description?.trim()
    || `${profile.school.name} — інформація про мотошколу, навчальні програми та контакти.`;
  const url = `https://motoinstructor.app/school/${slug}`;
  return {
    title: profile.school.name,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "Motoinstructor.app", title: profile.school.name, description, locale: "uk_UA" },
    robots: { index: true, follow: true },
  };
}

export default async function SchoolPage({ params }: Props) {
  const { slug } = await params;
  const profile = await getPublicSchoolProfile(slug);
  if (!profile) notFound();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: profile.school.name,
    url: `https://motoinstructor.app/school/${slug}`,
    description: profile.school.description || undefined,
    telephone: profile.school.phone || undefined,
    contactPoint: profile.school.contactName ? { "@type": "ContactPoint", name: profile.school.contactName } : undefined,
    sameAs: profile.school.instagram ? [profile.school.instagram.startsWith("https://") ? profile.school.instagram : `https://www.instagram.com/${profile.school.instagram.replace(/^@/, "")}/`] : undefined,
    address: profile.locations.length ? profile.locations.map((location) => ({
      "@type": "PostalAddress",
      streetAddress: location.address || undefined,
      name: location.name,
      addressCountry: "UA",
    })) : undefined,
  };

  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
    <PublicSchoolPage slug={slug} profile={profile} />
  </>;
}
