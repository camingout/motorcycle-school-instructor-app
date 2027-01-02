import type { Metadata } from "next";
import KnowledgePage from "./knowledge-page";

export const metadata: Metadata = {
  title: "База знань MotoInstructor - інструкції для мотоінструкторів",
  description: "Практичні інструкції з використання MotoInstructor: керування заняттями, учнями, розкладом і роботою мотошколи.",
  alternates: { canonical: "https://motoinstructor.app/knowledge", languages: { uk: "https://motoinstructor.app/knowledge", en: "https://motoinstructor.app/en/knowledge" } }
};

export default function KnowledgeIndexPage() {
  return <KnowledgePage locale="uk" />;
}
