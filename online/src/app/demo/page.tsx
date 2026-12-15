import type { Metadata } from "next";
import { DemoWorkspace } from "./demo-workspace";

export const metadata: Metadata = {
  title: "Демо календаря | Instructor Pro",
  description: "Демонстрація календаря занять на тестових даних.",
  openGraph: {
    title: "Демо календаря | Instructor Pro",
    description: "Демонстрація календаря занять на тестових даних.",
  },
  alternates: null,
  robots: { index: false, follow: false },
};

export default function DemoPage() {
  return <DemoWorkspace />;
}
