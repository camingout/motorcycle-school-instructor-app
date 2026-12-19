"use client";

type Props = { locale: "uk" | "en" };

const copy = {
  uk: {
    overviewEyebrow: "ЩО ВИ ОТРИМАЄТЕ ПІСЛЯ ВСТАНОВЛЕННЯ",
    overviewTitle: "Офіційний Instructor Pro для Android",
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
    valueTitle: "Що вміє Instructor Pro",
    valueLead: "Після встановлення ви зможете планувати практичні заняття, зберігати інформацію про учнів, фіксувати проведені уроки та бачити стан навчання й оплат.",
    valuePoints: [
      ["Розклад занять мотоінструктора", "Плануйте практичні уроки, контролюйте завантаженість і швидко знаходьте потрібне заняття.", "/download/screens/schedule.svg", "Розклад занять мотоінструктора в Instructor Pro"],
      ["Учні та особисті картки", "Переглядайте список учнів, контакти, навчальні курси й потрібну інформацію перед заняттям.", "/download/screens/students.svg", "Список учнів у мобільному застосунку Instructor Pro"],
      ["Історія занять та навчання", "Зберігайте послідовність проведених уроків і повертайтеся до попередніх занять у картці учня.", "/download/screens/student-profile.svg", "Картка учня з прогресом та історією занять"],
      ["Контроль прогресу курсу 1/10 і 1/15", "Бачте, яке заняття за рахунком проходить учень, скільки уроків уже завершено та скільки ще попереду.", "/download/screens/course-progress.svg", "Прогрес навчального курсу в Instructor Pro"],
      ["Облік оплат за заняття", "Перевіряйте фінансовий стан навчання та переглядайте оплачені й очікувані платежі в одному розділі.", "/download/screens/payments.svg", "Облік оплат за навчання в Instructor Pro"],
      ["Google Calendar для розкладу", "Синхронізуйте заняття з застосунку до Google Calendar. Це одностороння синхронізація: календар отримує події з Instructor Pro.", "/download/screens/google-calendar.svg", "Підключення Google Calendar до Instructor Pro"],
    ],
    backupEyebrow: "НОВЕ · ЛОКАЛЬНЕ РЕЗЕРВУВАННЯ",
    backupTitle: "Резервні копії локальних даних",
    backupLead: "Застосунок створює резервні копії без підключення до інтернету. Це дає змогу зберегти робочі дані окремим архівом на Android-пристрої.",
    backupCards: [
      ["Автоматичні копії", "Застосунок планує щоденне резервування після 23:00. Android може відкласти фонове завдання, тому пропущена копія створюється під час наступного відкриття застосунку."],
      ["7 щоденних + місячні", "Зберігаються сім останніх коректних щоденних архівів і одна копія за кожен місяць без обмеження строку зберігання."],
      ["Перевірене відновлення", "Перед відновленням архів перевіряється. Ви побачите дату й кількість записів та підтвердите заміну поточних локальних даних."],
    ],
    backupNote: "Архіви зберігаються на пристрої в Documents/MotoInstructor/Backup. Їх можна створити вручну або експортувати. Це локальне резервування, не хмарна копія. Архіви можуть містити персональні дані учнів — зберігайте пристрій і файли в безпечному місці.",
    integrationsEyebrow: "ІНТЕГРАЦІЇ ТА ЗАПИС",
    integrationsTitle: "Додаткові можливості",
    integrationsLead: "Окрім основних інструментів обліку, доступні інтеграція з Google Calendar та онлайн-запис учнів.",
    integrations: [
      ["Google Calendar", "Підтримується одностороння синхронізація з Google Calendar: заняття, створені в застосунку, передаються до підключеного календаря."],
      ["Онлайн-запис", "Публічна форма запису дає змогу учням надіслати запит на заняття відповідно до доступних часових слотів. Інструктор опрацьовує запит у робочому просторі."],
      ["Для інструктора та мотошколи", "Основний сценарій — щоденна робота приватного мотоінструктора. Паралельно розвиваються інструменти для команд і адміністрування мотошколи."],
    ],
    faqEyebrow: "ПОШИРЕНІ ЗАПИТАННЯ",
    faqTitle: "Встановлення, оновлення та дані",
    faq: [
      ["Що саме завантажується на цій сторінці?", "Тут розміщується офіційний APK-файл Android-застосунку Instructor Pro. На сторінці вказуються номер версії, номер збірки, дата публікації, розмір файлу та SHA-256 для перевірки цілісності."],
      ["Чи потрібен інтернет для роботи застосунку?", "Основні дані та робота з розкладом зберігаються локально на пристрої. Для окремих інтеграцій, зокрема синхронізації з Google Calendar та онлайн-запису, потрібне підключення до інтернету."],
      ["Чи це офіційний APK Instructor Pro?", "Так. Завантаження на цій сторінці веде до офіційного Android-релізу Instructor Pro. Перед встановленням перевірте назву й версію файлу."],
      ["Чи синхронізуються заняття з Google Calendar?", "Так, передбачена одностороння синхронізація з застосунку до Google Calendar. Зміни в Google Calendar не імпортуються назад у розклад Instructor Pro."],
      ["Чи збережуться дані під час оновлення?", "Оновлення поверх установленої версії зберігає локальні дані застосунку, якщо APK підписаний тим самим ключем. Перед оновленням завжди використовуйте офіційний файл із цієї сторінки."],
      ["Як встановити APK на Android?", "Натисніть «Завантажити APK», відкрийте завантажений файл на Android-пристрої та підтвердьте встановлення. Якщо Android попросить, дозвольте браузеру або файловому менеджеру встановлювати застосунки з цього джерела. Після встановлення цей дозвіл можна вимкнути в налаштуваннях системи."],
      ["Як працює резервне копіювання?", "Instructor Pro може автоматично створювати щоденні локальні архіви після 23:00, зберігати сім останніх щоденних копій і місячні архіви без обмеження строку. Також можна створити або експортувати архів вручну. Android може відкласти фонове завдання; пропущена копія створюється під час наступного відкриття застосунку."],
      ["Де зберігаються резервні копії?", "Резервні копії зберігаються локально на Android-пристрої в Documents/MotoInstructor/Backup. Це не хмарне сховище; синхронізація архівів із Google Drive наразі не підтримується."],
    ],
    finalTitle: "Завантажте Instructor Pro для Android",
    finalText: "Отримайте актуальний офіційний APK зі сторінки завантаження та встановіть Instructor Pro на свій Android-пристрій.",
    backToTop: "До завантаження",
  },
  en: {
    overviewEyebrow: "WHAT YOU GET AFTER INSTALLING",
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
    valueTitle: "What you can do with Instructor Pro",
    valueLead: "After installing the app, you can schedule practical lessons, keep student records, log completed sessions and track course progress and payments.",
    valuePoints: [
      ["Motorcycle instructor schedule", "Plan practical lessons, manage your availability and quickly find the session you need.", "/download/screens/schedule.svg", "Motorcycle instructor lesson schedule in Instructor Pro"],
      ["Students and profiles", "Browse student records, contact details and course information before each lesson.", "/download/screens/students.svg", "Student list in the Instructor Pro mobile app"],
      ["Lesson history and records", "Keep a sequence of completed sessions and review previous lessons in each student profile.", "/download/screens/student-profile.svg", "Student profile with course progress and lesson history"],
      ["Course progress tracking", "See the current lesson number, completed sessions and how many lessons remain in a course.", "/download/screens/course-progress.svg", "Training course progress in Instructor Pro"],
      ["Lesson payment tracking", "Review payment status and see paid or outstanding lesson payments in one place.", "/download/screens/payments.svg", "Lesson payment tracking in Instructor Pro"],
      ["Google Calendar for instructors", "Sync lessons from the app to Google Calendar. Synchronization is one-way: calendar events are sent from Instructor Pro.", "/download/screens/google-calendar.svg", "Google Calendar connection in Instructor Pro"],
    ],
    backupEyebrow: "NEW · LOCAL BACKUP",
    backupTitle: "Local backups for your work data",
    backupLead: "Create local backup archives on your Android device without an internet connection. You can make a copy manually or let the app schedule backups automatically.",
    backupCards: [
      ["Automatic backups", "The app schedules a daily backup after 11 PM. Android may defer background work, so a missed backup is created the next time you open the app."],
      ["7 daily + monthly archives", "The seven most recent valid daily archives are retained, along with one archive for every month indefinitely."],
      ["Verified restore", "Each archive is checked before restore. Review its date and record count, then confirm before replacing current local data."],
    ],
    backupNote: "Archives are stored on your device in Documents/MotoInstructor/Backup. You can also create or export them manually. This is local backup, not cloud storage. Archives may contain students’ personal information — keep your device and files secure.",
    integrationsEyebrow: "CALENDAR & BOOKING",
    integrationsTitle: "Additional features",
    integrationsLead: "Alongside its core record-keeping tools, Instructor Pro supports Google Calendar synchronization and online lesson requests.",
    integrations: [
      ["Google Calendar", "One-way sync is supported: lessons created in the app are sent to the connected Google Calendar."],
      ["Online booking", "A public booking form lets students submit lesson requests based on available time slots. The instructor manages requests in the workspace."],
      ["For instructors and schools", "The primary use case is the daily work of an independent motorcycle instructor, with team and motorcycle school administration tools developing alongside it."],
    ],
    faqEyebrow: "FREQUENTLY ASKED QUESTIONS",
    faqTitle: "Installation, updates and your data",
    faq: [
      ["What file is available on this page?", "This page provides the official Instructor Pro Android APK. Release details include the version, build number, publication date, file size and SHA-256 checksum."],
      ["Does the app need an internet connection?", "Your core records and schedule are stored locally on your device. Internet access is needed for online features such as Google Calendar synchronization and student booking."],
      ["Is this the official Instructor Pro APK?", "Yes. The download link on this page points to the official Instructor Pro Android release. Check the app name and version before installing."],
      ["Does it sync with Google Calendar?", "Yes. One-way synchronization sends lessons from the app to Google Calendar. Changes made in Google Calendar are not imported back into the Instructor Pro schedule."],
      ["Will my data remain when I update?", "Installing an update over the existing app preserves its local data when the APK is signed with the same key. Always use the official file from this page."],
      ["How do I install the APK on Android?", "Tap Download APK, open the downloaded file on your Android device and confirm installation. If prompted, allow your browser or file manager to install apps from this source. You can turn this permission off again in Android settings after installation."],
      ["How do backups work?", "Instructor Pro can create daily local archives after 11 PM, retain the latest seven daily copies and keep monthly archives indefinitely. You can also create or export an archive manually. Android may defer background work; a missed backup is created the next time you open the app."],
      ["Where are my backups stored?", "Backups are stored locally on your Android device in Documents/MotoInstructor/Backup. They are not stored in the cloud, and Google Drive backup is not currently supported."],
    ],
    finalTitle: "Download Instructor Pro for Android",
    finalText: "Get the latest official APK from this page and install Instructor Pro on your Android device.",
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

      <section className="download-integrations download-backup">
        <div className="download-content-heading">
          <span className="mh-eyebrow">{t.backupEyebrow}</span>
          <h2>{t.backupTitle}</h2>
          <p>{t.backupLead}</p>
        </div>
        <div className="download-integration-grid">
          {t.backupCards.map(([title, description]) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
        <p className="download-backup-note">{t.backupNote}</p>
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
