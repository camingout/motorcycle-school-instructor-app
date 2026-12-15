import { demoCourses, demoStudents } from "@/demo/demo-data";
import type { DemoLesson } from "@/demo/demo-data";
import { getDemoCourseProgress } from "@/demo/demo-data-adapter";
import styles from "./demo.module.css";

export function DemoCoursesPanel({ lessons }: { lessons: readonly DemoLesson[] }) {
  return (
    <main className="schedule-settings-shell">
      <header className={styles.panelHeading}>
        <div><span className={styles.eyebrow}>ДЕМО РЕЖИМ · ЛОКАЛЬНІ ДАНІ</span><h1>Навчальні програми</h1><p>Курси та прогрес учнів на вигаданих тестових даних.</p></div>
        <span className={styles.countBadge}>{demoCourses.length}</span>
      </header>
      <section className={styles.dataGrid} aria-label="Демонстраційні курси">
        {demoCourses.map(course => {
          const student = demoStudents.find(item => item.id === course.studentId);
          const courseProgress = getDemoCourseProgress(course, lessons);
          const progress = Math.round(courseProgress.completedLessons / course.totalLessons * 100);
          return <article className={styles.dataCard} key={course.id}>
            <h2>{course.name}</h2>
            <span className={styles.courseStudent}>{student?.fullName ?? "Учня не знайдено"}</span>
            <div className={styles.dataMeta}><strong>{courseProgress.completedLessons}/{course.totalLessons} проведено</strong><span>{courseProgress.occupiedLessons} номерів зайнято · {courseProgress.remainingLessons} вільно</span></div>
            <div className={styles.progressTrack} role="progressbar" aria-label={`Прогрес курсу: ${course.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
            <p>{progress}% курсу завершено</p>
          </article>;
        })}
      </section>
    </main>
  );
}
