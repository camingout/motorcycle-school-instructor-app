import { demoCourses } from "@/demo/demo-data";
import type { DemoLesson, DemoStudent } from "@/demo/demo-data";
import { getDemoCourseProgress } from "@/demo/demo-data-adapter";
import styles from "./demo.module.css";

export function DemoStudentsPanel({ lessons, students }: { lessons: readonly DemoLesson[]; students: readonly DemoStudent[] }) {
  return (
    <main className="schedule-settings-shell">
      <header className={styles.panelHeading}>
        <div><span className={styles.eyebrow}>ДЕМО РЕЖИМ · ЛОКАЛЬНІ ДАНІ</span><h1>Учні</h1><p>Вигадані профілі та поточний прогрес навчання.</p></div>
        <span className={styles.countBadge}>{students.length}</span>
      </header>
      <section className={styles.dataGrid} aria-label="Демонстраційні учні">
        {students.map(student => {
          const courses = demoCourses.filter(course => course.studentId === student.id);
          return <article className={styles.dataCard} key={student.id}>
            <h2>{student.fullName}</h2>
            <p>{student.phone}</p>
            {courses.length ? courses.map(course => {
              const progress = getDemoCourseProgress(course, lessons);
              return <div key={course.id} className={styles.dataMeta}><strong>{course.name}</strong><span>{progress.completedLessons}/{course.totalLessons} занять</span></div>;
            }) : <p>Курс ще не призначено.</p>}
          </article>;
        })}
      </section>
    </main>
  );
}
