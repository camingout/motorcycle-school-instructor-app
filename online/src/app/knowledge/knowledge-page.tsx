"use client";

import Link from "next/link";
import PublicSiteHeader from "../public-site-header";
import { usePreferences } from "../preferences-provider";
import type { KnowledgeArticle } from "./knowledge-data";
import styles from "./knowledge-page.module.css";

type Props = { locale: "uk" | "en"; article?: KnowledgeArticle };

const labels = {
  uk: { home: "База знань", back: "Усі статті", read: "Інструкції для роботи з MotoInstructor", related: "Пов'язана інструкція", footer: "Практичні інструкції для мотоінструкторів і мотошкіл" },
  en: { home: "Knowledge Base", back: "All articles", read: "Guides to using MotoInstructor", related: "Related guide", footer: "Practical guides for motorcycle instructors and schools" }
};

export default function KnowledgePage({ locale, article }: Props) {
  const { theme } = usePreferences();
  const copy = labels[locale];
  const isEnglish = locale === "en";
  const homeHref = isEnglish ? "/en/knowledge" : "/knowledge";
  const counterpart = article?.slug === "baza-uchniv-motoshkoly"
    ? "/en/knowledge/motorcycle-school-students"
    : article?.slug === "uchni-android"
      ? "/en/knowledge/android-student-directory"
      : article?.slug === "motorcycle-school-students"
        ? "/knowledge/baza-uchniv-motoshkoly"
        : article?.slug === "android-student-directory"
          ? "/knowledge/uchni-android"
          : article?.slug === "driving-lesson-calendar"
            ? "/knowledge/kalendar-zaniat"
            : article?.slug === "kalendar-zaniat"
              ? "/en/knowledge/driving-lesson-calendar"
              : article?.slug === "stvorennia-zaniattia"
                ? "/en/knowledge/create-driving-lesson"
                : article?.slug === "create-driving-lesson"
                  ? "/knowledge/stvorennia-zaniattia"
                  : article?.slug === "redahuvannia-perenesennia-zaniat"
                    ? "/en/knowledge/edit-reschedule-driving-lessons"
                    : article?.slug === "edit-reschedule-driving-lessons"
                      ? "/knowledge/redahuvannia-perenesennia-zaniat"
                      : article?.slug === "skasuvannia-zaniattia-propusk"
                        ? "/en/knowledge/cancel-lesson-no-show"
                        : article?.slug === "cancel-lesson-no-show"
                          ? "/knowledge/skasuvannia-zaniattia-propusk"
                          : article?.slug === "istoriia-zaniat-prohres-uchniv"
                            ? "/en/knowledge/lesson-history-student-progress"
                            : article?.slug === "lesson-history-student-progress"
                              ? "/knowledge/istoriia-zaniat-prohres-uchniv"
                              : article?.slug === "osoblyvi-dni-filii"
                                ? "/en/knowledge/branch-special-days"
                                : article?.slug === "branch-special-days"
                                  ? "/knowledge/osoblyvi-dni-filii"
                                  : article?.slug === "instructor-workload"
                                    ? "/knowledge/zavantazhenist-instruktora"
                                    : article?.slug === "zavantazhenist-instruktora"
                                      ? "/en/knowledge/instructor-workload"
                                      : article?.slug === "robochyi-hrafik-instruktora"
                                ? "/en/knowledge/instructor-working-schedule"
                                : article?.slug === "instructor-working-schedule"
                                  ? "/knowledge/robochyi-hrafik-instruktora"
                                  : undefined;

  return (
    <div className={styles.site}>
      <PublicSiteHeader locale={locale} currentPage="knowledge" languageHref={counterpart ?? (isEnglish ? "/knowledge" : "/en/knowledge")} showKnowledgeBase />
      <main className={styles.main}>
        <div className={styles.breadcrumbs}>
          <Link href={homeHref}>{copy.home}</Link>
          {article ? <><span aria-hidden="true">/</span><span>{article.category}</span></> : null}
        </div>
        {article ? (
          <article className={styles.article}>
            <header className={styles.articleHeader}>
              <span className={styles.eyebrow}>{article.category}</span>
              <h1>{article.h1}</h1>
              <p className={styles.intro}>{article.intro}</p>
            </header>
            <div className={styles.articleBody}>
              {article.sections.map((section) => (
                <section className={styles.section} key={section.heading}>
                  <h2>{section.heading}</h2>
                  {section.image ? (
                    <figure className={styles.articleVisual}>
                      <img
                        src={section.image.startsWith("branch-special-days-") ? `/download/screens/${section.image}-${locale}.svg` : `/download/screens/${section.image}-${locale === "en" ? "en-" : ""}${theme === "dark" ? "dark" : "light"}.svg`}
                        alt={section.imageAlt ?? section.heading}
                        width="420"
                        height="680"
                        loading="lazy"
                      />
                    </figure>
                  ) : null}
                  {section.paragraphs?.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                  {section.steps ? <ol>{section.steps.map((step) => <li key={step}>{step}</li>)}</ol> : null}
                  {section.bullets ? <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul> : null}
                  {section.note ? <aside className={styles.note}><span>{isEnglish ? "Note" : "Зверніть увагу"}</span><p>{section.note}</p></aside> : null}
                </section>
              ))}
            </div>
            {article.related.length ? (
              <aside className={styles.related}>
                <span>{copy.related}</span>
                {article.related.map((item) => <Link href={item.href} key={item.href}>{item.label}<span aria-hidden="true"> ↗</span></Link>)}
              </aside>
            ) : null}
            <Link className={styles.backLink} href={homeHref}>← {copy.back}</Link>
          </article>
        ) : (
          <section className={styles.index}>
            <span className={styles.eyebrow}>{isEnglish ? "HELP CENTRE" : "ДОВІДКОВИЙ ЦЕНТР"}</span>
            <h1>{isEnglish ? "MotoInstructor Knowledge Base" : "База знань MotoInstructor"}</h1>
            <p className={styles.indexIntro}>{isEnglish ? "Practical instructions for managing lessons, students and the everyday work of a motorcycle instructor or school." : "Практичні інструкції з керування заняттями, учнями та щоденною роботою мотоінструктора або мотошколи."}</p>
            <h2>{isEnglish ? "Guides" : "Інструкції"}</h2>
            <div className={styles.cards}>
              {(isEnglish ? [
                { href: "/en/knowledge/motorcycle-school-students", title: "How to Manage Students in MotoInstructor", text: "Find, add and edit student profiles in the shared web directory." },
                { href: "/en/knowledge/android-student-directory", title: "How to Manage Students in the Android App", text: "Manage your personal student directory and contact details on Android." },
                { href: "/en/knowledge/driving-lesson-calendar", title: "How to Use the Driving Lesson Calendar", text: "View your daily schedule, select dates and understand lesson cards in the Android app." },
                { href: "/en/knowledge/create-driving-lesson", title: "How to Create a Driving Lesson", text: "Add a personal lesson, select a student and set time, duration and payment details." },
                { href: "/en/knowledge/edit-reschedule-driving-lessons", title: "How to Edit and Reschedule Lessons", text: "Edit personal Android lessons and reschedule motorcycle school lessons in the web dashboard." },
                { href: "/en/knowledge/cancel-lesson-no-show", title: "How to Cancel a Lesson or Record a No-Show", text: "Record no-shows and manage lesson cancellations on Android and in the web dashboard." },
                { href: "/en/knowledge/lesson-history-student-progress", title: "Lesson History and Student Progress", text: "Review recent lessons, course progress, monthly workload and payment history." },
                { href: "/en/knowledge/instructor-working-schedule", title: "Instructor and Branch Working Schedules", text: "Configure working hours, breaks, branch schedules and special days." },
                { href: "/en/knowledge/branch-special-days", title: "Branch Special Days", text: "Add days off, adjusted hours and additional working days for specific dates." },
                { href: "/en/knowledge/instructor-workload", title: "Instructor Workload and Available Time", text: "Review lesson lists, monthly workload and available time slots in the web dashboard." }
              ] : [
                { href: "/knowledge/baza-uchniv-motoshkoly", title: "Як керувати базою учнів у MotoInstructor", text: "Пошук, додавання та редагування карток у спільній базі вебкабінету." },
                { href: "/knowledge/uchni-android", title: "Як керувати учнями в Android-застосунку", text: "Особистий довідник учнів, контактні дані та зв'язок зі смартфона." },
                { href: "/knowledge/kalendar-zaniat", title: "Як користуватися календарем занять", text: "Перегляд денного розкладу, вибір дати та картки занять в Android-застосунку." },
                { href: "/knowledge/stvorennia-zaniattia", title: "Як створити заняття в MotoInstructor", text: "Додавання особистого заняття, вибір учня, часу, типу та інформації про оплату." },
                { href: "/knowledge/redahuvannia-perenesennia-zaniat", title: "Як редагувати та переносити заняття", text: "Редагування особистих занять в Android і перенесення уроків у вебкабінеті мотошколи." },
                { href: "/knowledge/skasuvannia-zaniattia-propusk", title: "Як скасувати заняття або зафіксувати пропуск", text: "Фіксація неявки та скасування особистих і шкільних занять з урахуванням ролей." },
                { href: "/knowledge/istoriia-zaniat-prohres-uchniv", title: "Історія занять та прогрес учнів", text: "Перегляд останніх уроків, прогресу курсу, місячної статистики та оплат." },
                { href: "/knowledge/robochyi-hrafik-instruktora", title: "Робочий графік інструктора та філії", text: "Налаштування робочих годин, перерв, графіків філій та особливих днів." },
                { href: "/knowledge/osoblyvi-dni-filii", title: "Особливі дні філії", text: "Додавання вихідних, змінених годин і додаткових робочих днів для конкретної дати." },
                { href: "/knowledge/zavantazhenist-instruktora", title: "Завантаженість інструктора та вільний час", text: "Перегляд списку занять, місячної завантаженості й доступних часових проміжків у вебкабінеті." }
              ]).map((item) => (
                <Link className={styles.card} href={item.href} key={item.href}>
                  <span>{item.href.includes("calendar") || item.href.includes("kalendar") || item.href.includes("create-driving-lesson") || item.href.includes("stvorennia-zaniattia") || item.href.includes("cancel-lesson-no-show") || item.href.includes("skasuvannia-zaniattia-propusk") || item.href.includes("lesson-history-student-progress") || item.href.includes("istoriia-zaniat-prohres-uchniv") || item.href.includes("instructor-working-schedule") || item.href.includes("robochyi-hrafik-instruktora") || item.href.includes("osoblyvi-dni-filii") || item.href.includes("branch-special-days") || item.href.includes("instructor-workload") || item.href.includes("zavantazhenist-instruktora") ? (isEnglish ? "LESSON MANAGEMENT" : "УПРАВЛІННЯ ЗАНЯТТЯМИ") : (isEnglish ? "STUDENT MANAGEMENT" : "УПРАВЛІННЯ УЧНЯМИ")}</span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                  <b>{isEnglish ? "Read guide" : "Читати інструкцію"} <span aria-hidden="true">↗</span></b>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
      <footer className={styles.footer}>
        <Link href={isEnglish ? "/en" : "/"} className={styles.footerBrand}>motoinstructor<span>.app</span></Link>
        <span>{copy.footer}</span>
        <Link href={isEnglish ? "/en/download" : "/download"}>{isEnglish ? "Download the app" : "Завантажити застосунок"}</Link>
      </footer>
    </div>
  );
}
