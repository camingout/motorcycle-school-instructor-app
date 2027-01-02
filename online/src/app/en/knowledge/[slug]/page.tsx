import type { Metadata } from "next";
import { notFound } from "next/navigation";
import KnowledgePage from "../../../knowledge/knowledge-page";
import { getArticle, getArticles } from "../../../knowledge/knowledge-data";

export const dynamicParams = false;

export function generateStaticParams() {
  return getArticles("en").map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle("en", slug);
  if (!article) return {};
  const counterpart = slug === "motorcycle-school-students" ? "/knowledge/baza-uchniv-motoshkoly" : slug === "android-student-directory" ? "/knowledge/uchni-android" : slug === "create-driving-lesson" ? "/knowledge/stvorennia-zaniattia" : slug === "lesson-history-student-progress" ? "/knowledge/istoriia-zaniat-prohres-uchniv" : slug === "instructor-working-schedule" ? "/knowledge/robochyi-hrafik-instruktora" : slug === "branch-special-days" ? "/knowledge/osoblyvi-dni-filii" : slug === "instructor-workload" ? "/knowledge/zavantazhenist-instruktora" : "/knowledge/kalendar-zaniat";
  const canonical = `https://motoinstructor.app/en/knowledge/${slug}`;
  return {
    title: article.title,
    description: article.description,
    alternates: { canonical, languages: { uk: `https://motoinstructor.app${counterpart}`, en: canonical } },
    openGraph: { title: article.title, description: article.description, url: canonical, siteName: "Motoinstructor.app", locale: "en_US", type: "article" }
  };
}

export default async function EnglishKnowledgeArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticle("en", slug);
  if (!article) notFound();
  return <KnowledgePage locale="en" article={article} />;
}
