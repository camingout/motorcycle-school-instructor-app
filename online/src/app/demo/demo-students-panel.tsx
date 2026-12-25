import { demoCourses, localizeDemoText } from "@/demo/demo-data";
import type { DemoLesson, DemoStudent } from "@/demo/demo-data";
import { getDemoCourseProgress } from "@/demo/demo-data-adapter";
import styles from "./demo.module.css";

export function DemoStudentsPanel({ lessons, students, locale = "uk" }: { lessons: readonly DemoLesson[]; students: readonly DemoStudent[]; locale?: "uk" | "en" }) {
  const en = locale === "en";
  return (
    <main className="schedule-settings-shell">
      <header className={styles.panelHeading}>
        <div><span className={styles.eyebrow}>{en ? "DEMO MODE · LOCAL DATA" : "ДЕМО РЕЖИМ · ЛОКАЛЬНІ ДАНІ"}</span><h1>{en ? "Students" : "Учні"}</h1><p>{en ? "Sample profiles and current training progress." : "Вигадані профілі та поточний прогрес навчання."}</p></div>
        <span className={styles.countBadge}>{students.length}</span>
      </header>
      <section className={styles.dataGrid} aria-label={en ? "Demo students" : "Демонстраційні учні"}>
        {students.map(student => {
          const courses = demoCourses.filter(course => course.studentId === student.id);
          return <article className={styles.dataCard} key={student.id}>
            <h2>{localizeDemoText(student.fullName, locale)}</h2>
            <p>{student.phone}</p>
            {courses.length ? courses.map(course => {
              const progress = getDemoCourseProgress(course, lessons);
              return <div key={course.id} className={styles.dataMeta}><strong>{localizeDemoText(course.name, locale)}</strong><span>{progress.completedLessons}/{course.totalLessons} {en ? "lessons" : "занять"}</span></div>;
            }) : <p>{en ? "No course assigned yet." : "Курс ще не призначено."}</p>}
          </article>;
        })}
      </section>
    </main>
  );
}
