"use client";

type Props = { locale: "uk" | "en" };

const copy = {
  uk: {
    overviewEyebrow: "ОДИН ЗАСТОСУНОК ДЛЯ ЩОДЕННОЇ РОБОТИ",
    overviewTitle: "Менше рутини — більше уваги учням",
    overviewLead: "Instructor Pro — мобільний застосунок і програма для мотоінструктора на Android, що об’єднує розклад, облік учнів, проведених занять, прогрес навчальних курсів та оплат в одному робочому просторі.",
    features: [
      ["Розклад мотоінструктора", "Плануйте робочий день, переглядайте заняття за датами та одразу бачте, хто і коли чекає на практику."],
      ["Облік учнів і картки", "Зберігайте контакти, курс і навчальну інформацію в картці учня, щоб не шукати дані в різних таблицях."],
      ["Історія проведених занять", "Фіксуйте уроки та повертайтеся до історії навчання, коли потрібно спланувати наступний етап."],
      ["Прогрес курсу 1/10 або 1/15", "Контролюйте номер поточного заняття та бачте, скільки уроків уже пройдено в межах курсу."],
      ["Облік оплат за навчання", "Тримайте інформацію про оплати поруч із навчальним процесом і контролюйте розрахунки з учнями."],
      ["Синхронізація з Google Calendar", "Передавайте заняття з Instructor Pro до підключеного Google Calendar та переглядайте свій графік у звичному календарі."],
    ],
    workflowEyebrow: "РОБОЧИЙ ПРОЦЕС",
    workflowTitle: "Усе важливе — в одному робочому просторі",
    workflowLead: "Застосунок створений для реального графіка інструктора: коли потрібно швидко перевірити наступне заняття, знайти інформацію про учня або зафіксувати результат уроку.",
    workflow: [
      ["01", "Заплануйте заняття", "Додайте заняття до розкладу та перегляньте заплановані уроки на день."],
      ["02", "Працюйте з карткою учня", "Перевірте інформацію про учня та його навчальний курс перед наступним уроком."],
      ["03", "Зафіксуйте результат", "Відобразіть проведене заняття, щоб зберігати актуальний прогрес навчання."],
    ],
    valueEyebrow: "ОДИН ЗАСТОСУНОК ДЛЯ ЩОДЕННОЇ РОБОТИ",
    valueTitle: "Усі ключові процеси мотоінструктора — в одному місці",
    valueLead: "Від першого запису в календарі до завершення навчального курсу: Instructor Pro допомагає організувати щоденну роботу, зберігати історію занять і не губити важливу інформацію про учнів.",
    valuePoints: [
      ["Розклад занять мотоінструктора", "Плануйте практичні уроки, контролюйте завантаженість і швидко знаходьте потрібне заняття.", "/download/screens/schedule.webp", "Розклад занять мотоінструктора в Instructor Pro"],
      ["Учні та особисті картки", "Переглядайте список учнів, контакти, навчальні курси й потрібну інформацію перед заняттям.", "/download/screens/students.webp", "Список учнів у мобільному застосунку Instructor Pro"],
      ["Історія занять та навчання", "Зберігайте послідовність проведених уроків і повертайтеся до попередніх занять у картці учня.", "/download/screens/student-profile.webp", "Картка учня з прогресом та історією занять"],
      ["Контроль прогресу курсу 1/10 і 1/15", "Бачте, яке заняття за рахунком проходить учень, скільки уроків уже завершено та скільки ще попереду.", "/download/screens/course-progress.webp", "Прогрес навчального курсу в Instructor Pro"],
      ["Облік оплат за заняття", "Перевіряйте фінансовий стан навчання та переглядайте оплачені й очікувані платежі в одному розділі.", "/download/screens/payments.webp", "Облік оплат за навчання в Instructor Pro"],
      ["Google Calendar для розкладу", "Синхронізуйте заняття з застосунку до Google Calendar. Це одностороння синхронізація: календар отримує події з Instructor Pro.", "/download/screens/google-calendar.webp", "Підключення Google Calendar до Instructor Pro"],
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
      ["Motorcycle instructor schedule", "Plan your working day, browse lessons by date and see who is scheduled for practical training."],
      ["Student records and profiles", "Keep contact details, course information and learning records together in each student profile."],
      ["Completed lesson history", "Record completed sessions and review training history when planning the next stage."],
      ["Course progress: 1/10 or 1/15", "Track the current lesson number and see how many sessions have been completed in the course."],
      ["Lesson payment tracking", "Keep payment information close to the training workflow and monitor student balances."],
      ["Google Calendar synchronization", "Send lessons from Instructor Pro to your connected Google Calendar and view your schedule in the calendar you already use."],
    ],
    workflowEyebrow: "DAILY WORKFLOW",
    workflowTitle: "The essentials in one workspace",
    workflowLead: "The app is designed around an instructor’s real working day: quickly checking the next lesson, finding student information or recording a completed session.",
    workflow: [
      ["01", "Schedule a lesson", "Add a lesson to your schedule and review the day’s upcoming sessions."],
      ["02", "Open a student profile", "Review student information and course progress before the next lesson."],
      ["03", "Record the result", "Mark the lesson as completed to keep training progress up to date."],
    ],
    valueEyebrow: "ONE APP FOR YOUR DAILY WORK",
    valueTitle: "The essential tools for motorcycle instructors, in one place",
    valueLead: "From the first calendar entry to course completion, Instructor Pro helps organize daily work, preserve lesson history and keep important student information close at hand.",
    valuePoints: [
      ["Motorcycle instructor schedule", "Plan practical lessons, manage your availability and quickly find the session you need.", "/download/screens/schedule.webp", "Motorcycle instructor lesson schedule in Instructor Pro"],
      ["Students and profiles", "Browse student records, contact details and course information before each lesson.", "/download/screens/students.webp", "Student list in the Instructor Pro mobile app"],
      ["Lesson history and records", "Keep a sequence of completed sessions and review previous lessons in each student profile.", "/download/screens/student-profile.webp", "Student profile with course progress and lesson history"],
      ["Course progress tracking", "See the current lesson number, completed sessions and how many lessons remain in a course.", "/download/screens/course-progress.webp", "Training course progress in Instructor Pro"],
      ["Lesson payment tracking", "Review payment status and see paid or outstanding lesson payments in one place.", "/download/screens/payments.webp", "Lesson payment tracking in Instructor Pro"],
      ["Google Calendar for instructors", "Sync lessons from the app to Google Calendar. Synchronization is one-way: calendar events are sent from Instructor Pro.", "/download/screens/google-calendar.webp", "Google Calendar connection in Instructor Pro"],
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
      <section className="download-overview download-showcase">
        <div className="download-content-heading">
          <span className="mh-eyebrow">{t.valueEyebrow}</span>
          <h2>{t.valueTitle}</h2>
          <p>{t.valueLead}</p>
        </div>
        <div className="download-showcase-list">
          {t.valuePoints.map(([title, description, image, alt], index) => (
            <article className={index % 2 ? "download-showcase-item is-reversed" : "download-showcase-item"} key={title}>
              <div className="download-showcase-copy">
                <span className="download-showcase-number">{String(index + 1).padStart(2, "0")}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
              <figure className="download-showcase-image">
                <img src={image} alt={alt} loading="lazy" width="380" height="620" />
              </figure>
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
