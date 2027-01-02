import type { Metadata } from "next";
import { notFound } from "next/navigation";
import KnowledgePage from "../knowledge-page";
import { getArticle, getArticles } from "../knowledge-data";

export const dynamicParams = false;

export function generateStaticParams() {
  return getArticles("uk").map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle("uk", slug);
  if (!article) return {};
  const counterpart = slug === "baza-uchniv-motoshkoly" ? "/en/knowledge/motorcycle-school-students" : slug === "uchni-android" ? "/en/knowledge/android-student-directory" : slug === "stvorennia-zaniattia" ? "/en/knowledge/create-driving-lesson" : slug === "istoriia-zaniat-prohres-uchniv" ? "/en/knowledge/lesson-history-student-progress" : slug === "robochyi-hrafik-instruktora" ? "/en/knowledge/instructor-working-schedule" : slug === "osoblyvi-dni-filii" ? "/en/knowledge/branch-special-days" : slug === "zavantazhenist-instruktora" ? "/en/knowledge/instructor-workload" : "/en/knowledge/driving-lesson-calendar";
  const canonical = `https://motoinstructor.app/knowledge/${slug}`;
  return {
    title: article.title,
    description: article.description,
    alternates: { canonical, languages: { uk: canonical, en: `https://motoinstructor.app${counterpart}` } },
    openGraph: { title: article.title, description: article.description, url: canonical, siteName: "Motoinstructor.app", locale: "uk_UA", type: "article" }
  };
}

export default async function KnowledgeArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticle("uk", slug);
  if (!article) notFound();
  return <KnowledgePage locale="uk" article={article} />;
}
