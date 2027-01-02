import type { Metadata } from "next";
import KnowledgePage from "../../knowledge/knowledge-page";

export const metadata: Metadata = {
  title: "MotoInstructor Knowledge Base - Guides for Motorcycle Instructors",
  description: "Practical MotoInstructor guides covering lesson management, students, scheduling and motorcycle school operations.",
  alternates: { canonical: "https://motoinstructor.app/en/knowledge", languages: { uk: "https://motoinstructor.app/knowledge", en: "https://motoinstructor.app/en/knowledge" } }
};

export default function EnglishKnowledgeIndexPage() {
  return <KnowledgePage locale="en" />;
}
