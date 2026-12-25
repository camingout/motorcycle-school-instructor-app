import { demoCourses, demoStudents, localizeDemoText } from "@/demo/demo-data";
import type { DemoLesson } from "@/demo/demo-data";
import { getDemoCourseProgress } from "@/demo/demo-data-adapter";
import styles from "./demo.module.css";

export function DemoCoursesPanel({ lessons, locale = "uk" }: { lessons: readonly DemoLesson[]; locale?: "uk" | "en" }) {
  const en = locale === "en";
  return (
    <main className="schedule-settings-shell">
      <header className={styles.panelHeading}>
        <div><span className={styles.eyebrow}>{en ? "DEMO MODE · LOCAL DATA" : "ДЕМО РЕЖИМ · ЛОКАЛЬНІ ДАНІ"}</span><h1>{en ? "Training courses" : "Навчальні програми"}</h1><p>{en ? "Courses and student progress using fictional sample data." : "Курси та прогрес учнів на вигаданих тестових даних."}</p></div>
        <span className={styles.countBadge}>{demoCourses.length}</span>
      </header>
      <section className={styles.dataGrid} aria-label={en ? "Demo courses" : "Демонстраційні курси"}>
        {demoCourses.map(course => {
          const student = demoStudents.find(item => item.id === course.studentId);
          const courseProgress = getDemoCourseProgress(course, lessons);
          const progress = Math.round(courseProgress.completedLessons / course.totalLessons * 100);
          return <article className={styles.dataCard} key={course.id}>
            <h2>{localizeDemoText(course.name, locale)}</h2>
            <span className={styles.courseStudent}>{localizeDemoText(student?.fullName ?? (en ? "Student not found" : "Учня не знайдено"), locale)}</span>
            <div className={styles.dataMeta}><strong>{courseProgress.completedLessons}/{course.totalLessons} {en ? "completed" : "проведено"}</strong><span>{courseProgress.occupiedLessons} {en ? "slots used · " : "номерів зайнято · "}{courseProgress.remainingLessons}{en ? " available" : " вільно"}</span></div>
            <div className={styles.progressTrack} role="progressbar" aria-label={en ? `Course progress: ${localizeDemoText(course.name, locale)}` : `Прогрес курсу: ${course.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
            <p>{progress}% {en ? "of course completed" : "курсу завершено"}</p>
          </article>;
        })}
      </section>
    </main>
  );
}
