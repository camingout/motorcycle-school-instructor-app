"use client";

type Props = { locale: "uk" | "en" };

const copy = {
  uk: {
    overviewEyebrow: "ОДИН ЗАСТОСУНОК ДЛЯ ЩОДЕННОЇ РОБОТИ",
    overviewTitle: "Менше рутини — більше уваги учням",
    overviewLead: "Instructor Pro — мобільний застосунок і програма для мотоінструктора на Android, що об’єднує розклад, облік учнів, проведених занять, прогрес навчальних курсів та оплат в одному робочому просторі.",
    features: [
      ["Розклад занять", "Плануйте робочий день, переглядайте заняття за датами та керуйте записами в одному календарі."],
      ["Облік учнів", "Зберігайте інформацію про учнів і швидко повертайтеся до потрібної картки під час планування наступного заняття."],
      ["Облік проведених занять", "Фіксуйте проведені уроки та відстежуйте послідовність занять у межах навчального курсу."],
      ["Прогрес курсу", "Бачте номер поточного заняття в курсі — наприклад, 4 із 10 — і розумійте, скільки занять уже пройдено."],
      ["Облік оплат", "Ведіть облік оплат за навчання та пов'язуйте фінансову інформацію з роботою з учнями."],
      ["Зручність у смартфоні", "Мобільний формат дає змогу перевірити розклад і потрібні дані між заняттями, не повертаючись до комп'ютера."],
    ],
    workflowEyebrow: "РОБОЧИЙ ПРОЦЕС",
    workflowTitle: "Усе важливе — в одному робочому просторі",
    workflowLead: "Застосунок створений для реального графіка інструктора: коли потрібно швидко перевірити наступне заняття, знайти інформацію про учня або зафіксувати результат уроку.",
    workflow: [
      ["01", "Заплануйте заняття", "Додайте заняття до розкладу та перегляньте заплановані уроки на день."],
      ["02", "Працюйте з карткою учня", "Перевірте інформацію про учня та його навчальний курс перед наступним уроком."],
      ["03", "Зафіксуйте результат", "Відобразіть проведене заняття, щоб зберігати актуальний прогрес навчання."],
    ],
    valueEyebrow: "ПРОГРАМА ДЛЯ РОБОТИ ІНСТРУКТОРА",
    valueTitle: "Не просто календар, а система обліку занять і учнів",
    valueLead: "Звичайний календар показує, коли запланований урок. Instructor Pro допомагає бачити ширшу картину: з ким ви займаєтеся, скільки занять уже проведено та як просувається навчальний курс.",
    valuePoints: [
      ["Розклад мотоінструктора", "Плануйте робочий день і тримайте майбутні заняття в одному календарі."],
      ["Облік учнів і занять", "Повертайтеся до інформації про учня та історії проведених уроків, коли плануєте подальше навчання."],
      ["Контроль прогресу й оплат", "Відстежуйте номер заняття в курсі та ведіть облік оплат за навчання."],
    ],
    integrationsEyebrow: "ІНТЕГРАЦІЇ ТА ЗАПИС",
    integrationsTitle: "Календар і запис учнів",
    integrationsLead: "Instructor Pro розвивається як інструмент не лише для особистого планування, а й для зручної взаємодії з учнями.",
    integrations: [
      ["Google Calendar", "Підтримується одностороння синхронізація з Google Calendar: заняття, створені в застосунку, передаються до підключеного календаря."],
      ["Онлайн-запис", "Публічна форма запису дає змогу учням надіслати запит на заняття відповідно до доступних часових слотів. Інструктор опрацьовує запит у робочому просторі."],
      ["Для інструктора та мотошколи", "Основний сценарій — щоденна робота приватного мотоінструктора. Паралельно розвиваються інструменти для команд і адміністрування мотошколи."],
    ],
    faqEyebrow: "ПОШИРЕНІ ЗАПИТАННЯ",
    faqTitle: "Що варто знати перед встановленням",
    faq: [
      ["Чим Instructor Pro відрізняється від звичайного календаря?", "Календар допомагає планувати час, а Instructor Pro поєднує розклад із картками учнів, обліком проведених занять, прогресом навчального курсу та оплатами."],
      ["Для кого створений Instructor Pro?", "Насамперед для мотоінструкторів, яким потрібен зручний мобільний інструмент для розкладу, учнів, проведених занять і навчального прогресу. Функціональність для мотошкіл розвивається окремо."],
      ["Чи можна користуватися застосунком на Android?", "Так. Ця сторінка призначена для офіційного Android APK. Коли стабільний реліз опубліковано, тут доступні його номер версії, розмір, контрольна сума та посилання на завантаження."],
      ["Чи синхронізуються заняття з Google Calendar?", "Так, передбачена одностороння синхронізація з застосунку до Google Calendar. Зміни в Google Calendar не імпортуються назад у розклад Instructor Pro."],
      ["Чи збережуться дані під час оновлення?", "Оновлення поверх установленої версії зберігає локальні дані застосунку, якщо APK підписаний тим самим ключем. Перед оновленням завжди використовуйте офіційний файл із цієї сторінки."],
      ["Як встановити APK?", "Завантажте файл на Android-пристрій, відкрийте його та підтвердьте встановлення. Android може попросити тимчасово дозволити встановлення застосунків із браузера або файлового менеджера."],
    ],
    finalTitle: "Організуйте роботу інструктора з Instructor Pro",
    finalText: "Завантажуйте офіційний Android-реліз із цієї сторінки та користуйтеся актуальною версією застосунку.",
    backToTop: "До завантаження",
  },
  en: {
    overviewEyebrow: "ONE APP FOR YOUR DAILY WORK",
    overviewTitle: "Less admin. More time for students.",
    overviewLead: "Instructor Pro is a mobile app for motorcycle instructors that helps keep the working day organized — from scheduling lessons to tracking student progress and payments.",
    features: [
      ["Lesson schedule", "Plan your working day, browse lessons by date and manage bookings in one calendar."],
      ["Student records", "Keep student information organized and quickly return to the right profile when planning the next lesson."],
      ["Completed lesson tracking", "Record completed lessons and follow their sequence within a training course."],
      ["Course progress", "See the current lesson number in a course — for example, 4 of 10 — and understand how much training is complete."],
      ["Payment tracking", "Keep track of lesson payments and connect financial records with your student workflow."],
      ["Made for your phone", "Check your schedule and important student details between lessons without returning to your computer."],
    ],
    workflowEyebrow: "DAILY WORKFLOW",
    workflowTitle: "The essentials in one workspace",
    workflowLead: "The app is designed around an instructor’s real working day: quickly checking the next lesson, finding student information or recording a completed session.",
    workflow: [
      ["01", "Schedule a lesson", "Add a lesson to your schedule and review the day’s upcoming sessions."],
      ["02", "Open a student profile", "Review student information and course progress before the next lesson."],
      ["03", "Record the result", "Mark the lesson as completed to keep training progress up to date."],
    ],
    valueEyebrow: "A WORK TOOL FOR INSTRUCTORS",
    valueTitle: "More than a calendar: lesson and student management",
    valueLead: "A regular calendar tells you when a lesson is scheduled. Instructor Pro helps you see the bigger picture: which student you are working with, how many lessons are complete and how the training course is progressing.",
    valuePoints: [
      ["Motorcycle instructor schedule", "Plan your working day and keep upcoming lessons together in one calendar."],
      ["Student and lesson records", "Return to student details and completed lesson history when planning the next training session."],
      ["Progress and payment tracking", "Follow the current lesson number in a course and keep track of training payments."],
    ],
    integrationsEyebrow: "CALENDAR & BOOKING",
    integrationsTitle: "Calendar sync and student booking",
    integrationsLead: "Instructor Pro is being developed as a tool for personal scheduling and smoother interaction with students.",
    integrations: [
      ["Google Calendar", "One-way sync is supported: lessons created in the app are sent to the connected Google Calendar."],
      ["Online booking", "A public booking form lets students submit lesson requests based on available time slots. The instructor manages requests in the workspace."],
      ["For instructors and schools", "The primary use case is the daily work of an independent motorcycle instructor, with team and motorcycle school administration tools developing alongside it."],
    ],
    faqEyebrow: "FREQUENTLY ASKED QUESTIONS",
    faqTitle: "Before you install",
    faq: [
      ["How is Instructor Pro different from a regular calendar?", "A calendar helps plan time. Instructor Pro connects the schedule with student profiles, completed lesson records, course progress and payment tracking."],
      ["Who is Instructor Pro for?", "Primarily motorcycle instructors who need a mobile tool for schedules, student records, completed lessons and course progress. Motorcycle school functionality is being developed separately."],
      ["Can I use the app on Android?", "Yes. This page is the official source for the Android APK. When a stable release is published, its version, file size, checksum and download link are shown here."],
      ["Does it sync with Google Calendar?", "Yes. One-way synchronization sends lessons from the app to Google Calendar. Changes made in Google Calendar are not imported back into the Instructor Pro schedule."],
      ["Will my data remain when I update?", "Installing an update over the existing app preserves its local data when the APK is signed with the same key. Always use the official file from this page."],
      ["How do I install the APK?", "Download the file to your Android device, open it and confirm installation. Android may ask you to allow app installs from your browser or file manager."],
    ],
    finalTitle: "Bring your instructor workflow together with Instructor Pro",
    finalText: "Get the official Android release from this page and keep your app up to date.",
    backToTop: "Go to download",
  },
} as const;

export default function DownloadContent({ locale }: Props) {
  const t = copy[locale];
  return (
    <>
      <section className="download-overview">
        <div className="download-content-heading">
          <span className="mh-eyebrow">{t.overviewEyebrow}</span>
          <h2>{t.overviewTitle}</h2>
          <p>{t.overviewLead}</p>
        </div>
        <div className="download-feature-grid">
          {t.features.map(([title, description], index) => (
            <article className="download-feature-card" key={title}>
              <span className="download-feature-number">{String(index + 1).padStart(2, "0")}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="download-workflow">
        <div className="download-content-heading">
          <span className="mh-eyebrow">{t.workflowEyebrow}</span>
          <h2>{t.workflowTitle}</h2>
          <p>{t.workflowLead}</p>
        </div>
        <div className="download-workflow-grid">
          {t.workflow.map(([number, title, description]) => (
            <article key={number}>
              <span>{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="download-value">
        <div className="download-content-heading">
          <span className="mh-eyebrow">{t.valueEyebrow}</span>
          <h2>{t.valueTitle}</h2>
          <p>{t.valueLead}</p>
        </div>
        <div className="download-value-grid">
          {t.valuePoints.map(([title, description], index) => (
            <article key={title}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="download-integrations">
        <div className="download-content-heading">
          <span className="mh-eyebrow">{t.integrationsEyebrow}</span>
          <h2>{t.integrationsTitle}</h2>
          <p>{t.integrationsLead}</p>
        </div>
        <div className="download-integration-grid">
          {t.integrations.map(([title, description]) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="download-faq">
        <div className="download-content-heading">
          <span className="mh-eyebrow">{t.faqEyebrow}</span>
          <h2>{t.faqTitle}</h2>
        </div>
        <div className="download-faq-list">
          {t.faq.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}<span>+</span></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="download-final-cta">
        <h2>{t.finalTitle}</h2>
        <p>{t.finalText}</p>
        <a className="mh-button" href="#download-release">{t.backToTop} <span>↑</span></a>
      </section>
    </>
  );
}
