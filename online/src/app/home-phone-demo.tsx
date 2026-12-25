"use client";

import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./home-phone-demo.module.css";
import { usePreferences } from "./preferences-provider";

type Screen = "day" | "schedule" | "students" | "more";
type MorePage = "profile" | "settings" | "help" | "backup";



const englishCopy: Record<string, string> = {
  "Головна": "Home",
  "Розклад": "Schedule",
  "Голос": "Voice",
  "Учні": "Students",
  "Ще": "More",
  "Майданчик · вправа 3": "Training area · exercise 3",
  "Місто · маршрут 2": "Road · route 2",
  "Майданчик · старт": "Training area · basics",
  "Андрій Коваль": "Andrew Carter",
  "Олена Марченко": "Olivia Martin",
  "Максим Бондар": "Max Brown",
  "Заняття завтра о 10:00 з Андрієм Ковалем": "A lesson tomorrow at 10:00 with Andrew Carter",
  "Системна панель Android": "Android status bar",
  "Увімкнути світлу тему": "Switch to light theme",
  "Увімкнути темну тему": "Switch to dark theme",
  "Відкрити профіль інструктора": "Open instructor profile",
  "← Назад": "← Back",
  "ДЕМОНСТРАЦІЯ ФУНКЦІЇ": "FEATURE DEMO",
  "Голосове введення": "Voice input",
  "Продиктуйте короткий опис майбутньої дії.": "Dictate a short description of the action.",
  "Демонстраційний запис триває": "Demo recording in progress",
  "Запис завершено": "Recording complete",
  "Завершити": "Stop",
  "Мікрофон і розпізнавання мовлення не використовуються. Усе нижче — вигаданий приклад.": "The microphone and speech recognition are not used. Everything below is a fictional example.",
  "Приклад розпізнаного тексту": "Recognised text example",
  "Виправити демонстраційний текст": "Edit demo text",
  "Попередній перегляд": "Preview",
  "Дія": "Action",
  "Нове заняття · демонстраційний запис": "New lesson · demo entry",
  "Дата й час": "Date & time",
  "Завтра · 10:00": "Tomorrow · 10:00",
  "Учень": "Student",
  "Готово": "Done",
  "Виправити": "Edit",
  "Скасувати": "Cancel",
  "СЕРЕДА · 18 ЧЕРВНЯ · СЬОГОДНІ": "WEDNESDAY · 18 JUNE · TODAY",
  "Мій день": "My day",
  "Вітаємо, Іване": "Welcome, Alex",
  "заняття": "lessons",
  "учні": "students",
  "вільне вікно": "free slot",
  "Сьогодні": "Today",
  "3 заняття": "3 lessons",
  "НАЙБЛИЖЧЕ ЗАНЯТТЯ": "NEXT LESSON",
  "Практичне заняття · 60 хв · курс A": "Practical lesson · 60 min · course A",
  "Перерва": "Break",
  "1 год": "1 hour",
  "Гарний темп!": "Great pace!",
  "Усі заняття на сьогодні заплановані.": "All lessons for today are scheduled.",
  "НАВЧАННЯ": "TRAINING",
  "Мої учні": "My students",
  "2 активні учні": "2 active students",
  "Курс A · 4 із 10 занять": "Course A · 4 of 10 lessons",
  "Курс B · 6 із 8 занять": "Course B · 6 of 8 lessons",
  "Курс A · 2 із 10 занять": "Course A · 2 of 10 lessons",
  "ПЛАНУВАННЯ": "SCHEDULING",
  "Графік": "Schedule",
  "Середа, 18 червня": "Wednesday, 18 June",
  "Заняття · Андрій Коваль": "Lesson · Andrew Carter",
  "Зайнято": "Booked",
  "Вільний час": "Available time",
  "Вільно": "Available",
  "Заняття · Олена Марченко": "Lesson · Olivia Martin",
  "Обідня перерва": "Lunch break",
  "ДОДАТКОВІ РОЗДІЛИ": "MORE",
  "Профіль і корисна інформація": "Profile and useful information",
  "Демонстраційні дані інструктора": "Sample instructor data",
  "Налаштування": "Settings",
  "Тема та вигляд застосунку": "App theme and appearance",
  "Довідка": "Help",
  "Підказки для роботи з демо": "Demo tips",
  "Резервне копіювання": "Backup",
  "Локальні архіви та відновлення": "Local backups and restore",
  "← Ще": "← More",
  "ОБЛІКОВИЙ ЗАПИС": "ACCOUNT",
  "Профіль": "Profile",
  "Іван Кравченко": "Alex Carter",
  "Інструктор · демопрофіль": "Instructor · demo profile",
  "Проведено занять": "Lessons completed",
  "Досвід роботи": "Experience",
  "5 років": "5 years",
  "Це демонстраційний екран. Дані вигадані.": "This is a demo screen. The data is fictional.",
  "ПЕРСОНАЛІЗАЦІЯ": "PERSONALISATION",
  "Тема застосунку": "App theme",
  "Змінює оформлення демонстраційного екрана": "Changes the demo screen appearance",
  "Темна": "Dark",
  "Світла": "Light",
  "Налаштування діють лише під час перегляду демо.": "Settings apply only while viewing the demo.",
  "ДАНІ ТА БЕЗПЕКА · ДЕМО": "DATA & SECURITY · DEMO",
  "Локальні архіви": "Local backups",
  "Резервні копії містять заняття, учнів, курси, оплати та налаштування. Файли не шифруються — зберігайте їх у безпечному місці.": "Backups contain lessons, students, courses, payments and settings. Files are not encrypted — store them securely.",
  "Автоматично після 23:00": "Automatically after 11:00 PM",
  "Android може відкласти фоновий запуск.": "Android may delay background tasks.",
  "Демонстраційний перемикач": "Demo toggle",
  "Створити зараз": "Create now",
  "Експортувати": "Export",
  "Відновлення з копії": "Restore from backup",
  "Місячна копія": "Monthly backup",
  "Щоденна копія": "Daily backup",
  "Демоекран. Архіви та дії не створюються на сайті. У застосунку зберігаються сім останніх щоденних копій і місячні архіви.": "Demo screen. Backups and actions are not created on the website. The app keeps the seven most recent daily backups and monthly archives.",
  "ДОВІДКА": "HELP",
  "Як користуватися демо": "How to use the demo",
  "Навігація": "Navigation",
  "Перемикайте основні розділи нижньою панеллю. Кнопка «Голос» показує приклад локального голосового сценарію.": "Switch between the main sections using the bottom bar. The Voice button shows an example of an on-device voice workflow.",
  "Приховати підказки": "Hide tips",
  "Показати підказки": "Show tips",
  "Натисніть на картку заняття, щоб побачити додаткову інформацію. Пункти демо не створюють і не зберігають дані.": "Tap a lesson card to see more details. Demo actions do not create or save data.",
  "Навігація демозастосунку": "Demo app navigation",
  "Відкрити голосове введення": "Open voice input",
  "Інтерактивне демо": "Interactive demo",
  "До головної ↑": "Back to homepage ↑",
  "Відкрити інтерактивне демо застосунку MotoInstructor": "Open the interactive MotoInstructor app demo",
  "Натисніть, щоб дослідити": "Tap to explore",
  "Згорнути демо смартфон": "Close the demo phone",
  "Вигадані дані · без підключення до облікового запису": "Sample data · no account connected",
  "АК": "AC", "ОМ": "OM", "МБ": "MB", "ІК": "AC"
};
function localizeDemoNode(node: ReactNode): ReactNode {
  if (typeof node === "string") return englishCopy[node] ?? node;
  if (Array.isArray(node)) return node.map(localizeDemoNode);
  if (isValidElement<{ children?: ReactNode; [key: string]: unknown }>(node)) {
    const props = { ...node.props };
    for (const key of ["aria-label", "title", "placeholder"]) {
      if (typeof props[key] === "string") props[key] = englishCopy[props[key] as string] ?? props[key];
    }
    if (props.children !== undefined) props.children = localizeDemoNode(props.children);
    return cloneElement(node, props);
  }
  return node;
}

const lessons = [
  { time: "09:00", name: "Андрій Коваль", place: "Майданчик · вправа 3", color: "green" },
  { time: "11:00", name: "Олена Марченко", place: "Місто · маршрут 2", color: "blue" },
  { time: "15:00", name: "Максим Бондар", place: "Майданчик · старт", color: "orange" },
];

const navItems: ({ id: Screen; label: string } | { id: "voice"; label: string })[] = [
  { id: "day", label: "Головна" },
  { id: "schedule", label: "Розклад" },
  { id: "voice", label: "Голос" },
  { id: "students", label: "Учні" },
  { id: "more", label: "Ще" },
];

const autoDemoSteps: { screen: Screen; duration: number; voice?: boolean }[] = [
  { screen: "day", duration: 4_000 },
  { screen: "schedule", duration: 4_000 },
  { screen: "students", duration: 4_000 },
  { screen: "students", duration: 5_000, voice: true },
  { screen: "more", duration: 3_000 },
];
const autoVoiceTranscript = "Заняття завтра о 10:00 з Андрієм Ковалем";
const autoVoiceTranscriptEn = "A lesson tomorrow at 10:00 with Andrew Carter";

function NavigationIcon({ screen }: { screen: Screen }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
    {screen === "day" && <><path d="m3.5 10 8.5-7 8.5 7" /><path d="M5.5 9v11h13V9M9 20v-6h6v6" /></>}
    {screen === "schedule" && <><rect x="3.5" y="5" width="17" height="16" rx="2.5" /><path d="M8 3v4M16 3v4M4 9h16M8 13h2m4 0h2M8 17h2" /></>}
    {screen === "students" && <><circle cx="9" cy="8" r="3" /><path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20zM16 5.5a3 3 0 0 1 0 5.8M17 14a4.5 4.5 0 0 1 3.5 4.4V20h-3" /></>}
    {screen === "more" && <><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none" /></>}
  </svg>;
}

function MicrophoneIcon({ size = 24 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" /></svg>;
}

function ThemeIcon({ theme }: { theme: "light" | "dark" }) {
  return theme === "dark"
    ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8 8.7 8.7 0 1 0 20.2 15.2Z" /></svg>
    : <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
}

function MoreIcon({ kind }: { kind: MorePage }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
    {kind === "profile" && <><circle cx="12" cy="8" r="3.2" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0z" /></>}
    {kind === "settings" && <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1a1.7 1.7 0 1 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 1 1-3.4 0v-.2A1.7 1.7 0 0 0 7.8 17l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 1 1 0-3.4h.2A1.7 1.7 0 0 0 5.4 5.8l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 1 1 3.4 0v.2A1.7 1.7 0 0 0 17 3.4l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 1 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" /></>}
    {kind === "help" && <><circle cx="12" cy="12" r="9" /><path d="M9.7 9a2.4 2.4 0 1 1 4.3 1.5c-.8 1-2 1.2-2 2.8m0 3.2h.01" /></>}{kind === "backup" && <><path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z" /><path d="m9 12 2 2 4-4" /></>}
  </svg>;
}

function SystemIcon({ kind }: { kind: "signal" | "wifi" | "battery" }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (kind === "signal") return <svg viewBox="0 0 18 16" aria-hidden="true" {...common}><path d="M2 14V11m4 3V8m4 6V5m4 9V2" /></svg>;
  if (kind === "wifi") return <svg viewBox="0 0 18 16" aria-hidden="true" {...common}><path d="M1.5 5.5a11 11 0 0 1 15 0M4.5 8.5a6.5 6.5 0 0 1 9 0M7.5 11.5a2.2 2.2 0 0 1 3 0" /><circle cx="9" cy="14" r=".8" fill="currentColor" stroke="none" /></svg>;
  return <svg viewBox="0 0 22 16" aria-hidden="true" {...common}><rect x="1" y="2" width="17" height="12" rx="2" /><path d="M20 6v4" /><rect x="3.5" y="4.5" width="10" height="7" rx="1" fill="currentColor" stroke="none" /></svg>;
}

function AppScreen({ screen, setScreen, theme, setTheme, autoVoice, onManualInteraction, locale }: { screen: Screen; setScreen: (screen: Screen) => void; theme: "light" | "dark"; setTheme: (theme: "light" | "dark") => void; autoVoice: boolean; onManualInteraction: () => void; locale: "uk" | "en" }) {
  const [selectedLesson, setSelectedLesson] = useState<string | null>(null);
  const [morePage, setMorePage] = useState<MorePage | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const voiceButtonRef = useRef<HTMLButtonElement>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [transcript, setTranscript] = useState(locale === "en" ? autoVoiceTranscriptEn : autoVoiceTranscript);
  const [showHelpDetails, setShowHelpDetails] = useState(false);
  const showVoicePanel = voiceOpen || autoVoice;

  useEffect(() => {
    if (!autoVoice) return;

    setTranscript(locale === "en" ? autoVoiceTranscriptEn : autoVoiceTranscript);
    setIsEditingTranscript(false);
    setIsRecording(true);
    const timer = window.setTimeout(() => setIsRecording(false), 2_200);
    return () => window.clearTimeout(timer);
  }, [autoVoice]);

  function handleManualInteraction() {
    if (autoVoice && !voiceOpen) setVoiceOpen(true);
    onManualInteraction();
  }

  function handleManualKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && autoVoice && !voiceOpen) {
      event.preventDefault();
      setIsRecording(false);
      setIsEditingTranscript(false);
      setVoiceOpen(false);
      voiceButtonRef.current?.focus({ preventScroll: true });
      onManualInteraction();
      return;
    }
    handleManualInteraction();
  }

  useEffect(() => {
    if (!voiceOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      event.preventDefault();
      setVoiceOpen(false);
      setIsRecording(false);
      setIsEditingTranscript(false);
      voiceButtonRef.current?.focus({ preventScroll: true });
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [voiceOpen]);

  function openVoicePanel() {
    setTranscript(locale === "en" ? autoVoiceTranscriptEn : autoVoiceTranscript);
    setIsEditingTranscript(false);
    setIsRecording(true);
    setVoiceOpen(true);
  }

  function openMorePage(page: MorePage) {
    setVoiceOpen(false);
    setMorePage(page);
    setScreen("more");
  }

  function selectSection(next: Screen) {
    setVoiceOpen(false);
    setScreen(next);
    if (next !== "more") setMorePage(null);
  }

  return (
    <div className={`${styles.app} ${theme === "light" ? styles.appLight : ""}`} onPointerDownCapture={handleManualInteraction} onKeyDownCapture={handleManualKeyDown} onClickCapture={handleManualInteraction}>
      <div className={styles.statusBar} aria-label="Системна панель Android"><time dateTime="09:41">9:41</time><span className={styles.systemIcons}><SystemIcon kind="signal" /><SystemIcon kind="wifi" /><SystemIcon kind="battery" /></span></div>
      <header className={styles.appHeader}>
        <div><span className={styles.brand}>MOTO<span>INSTRUCTOR</span></span><span className={styles.demoTag}>DEMO</span></div>
        <div className={styles.headerActions}>
          <button className={styles.themeButton} type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Увімкнути світлу тему" : "Увімкнути темну тему"}><ThemeIcon theme={theme} /></button>
          <button className={styles.avatar} type="button" onClick={() => openMorePage("profile")} aria-label="Відкрити профіль інструктора">ІК</button>
        </div>
      </header>
      <div key={showVoicePanel ? "voice" : `${screen}-${morePage ?? "root"}`} className={styles.appContent}>
        {showVoicePanel && <section className={styles.voicePanel} aria-labelledby="voice-title">
          <button className={styles.backButton} type="button" onClick={() => setVoiceOpen(false)}>← Назад</button>
          <div className={styles.voiceHeading}><span className={styles.dateLabel}>ДЕМОНСТРАЦІЯ ФУНКЦІЇ</span><h2 id="voice-title">Голосове введення</h2><p>Продиктуйте короткий опис майбутньої дії.</p></div>
          <div className={`${styles.voiceMicArea} ${isRecording ? styles.recording : ""}`}>
            <div className={styles.voicePulse} aria-hidden="true" />
            <div className={styles.largeMic}><MicrophoneIcon size={34} /></div>
            <p role="status">{isRecording ? "Демонстраційний запис триває" : "Запис завершено"}</p>
            {isRecording && <button className={styles.voiceStop} type="button" onClick={() => setIsRecording(false)}>Завершити</button>}
          </div>
          <div className={styles.voiceNotice}>Мікрофон і розпізнавання мовлення не використовуються. Усе нижче — вигаданий приклад.</div>
          <section className={styles.transcriptCard}>
            <h3>Приклад розпізнаного тексту</h3>
            {isEditingTranscript ? <textarea value={transcript} onChange={(event) => setTranscript(event.target.value)} aria-label="Виправити демонстраційний текст" rows={2} /> : <p>«{transcript}»</p>}
          </section>
          <section className={styles.voicePreview}>
            <h3>Попередній перегляд</h3>
            <div><span>Дія</span><b>Нове заняття · демонстраційний запис</b></div>
            <div><span>Дата й час</span><b>Завтра · 10:00</b></div>
            <div><span>Учень</span><b>Андрій Коваль</b></div>
          </section>
          <div className={styles.voiceActions}>
            <button className={styles.secondaryAction} type="button" onClick={() => setIsEditingTranscript(value => !value)}>{isEditingTranscript ? "Готово" : "Виправити"}</button>
            <button className={styles.cancelAction} type="button" onClick={() => { setVoiceOpen(false); setIsRecording(false); setIsEditingTranscript(false); }}>Скасувати</button>
          </div>
        </section>}
        {!showVoicePanel && screen === "day" && <>
          <div className={styles.dateLabel}>СЕРЕДА · 18 ЧЕРВНЯ · СЬОГОДНІ</div>
          <h2>Мій день</h2>
          <p className={styles.welcome}>Вітаємо, Іване</p>
          <div className={styles.stats}>
            <div><strong>3</strong><span>заняття</span></div><div><strong>2</strong><span>учні</span></div><div><strong>1</strong><span>вільне вікно</span></div>
          </div>
          <div className={styles.sectionHeading}><h3>Сьогодні</h3><span>3 заняття</span></div>
          <div className={styles.lessonList}>
            {lessons.map((lesson, index) => <button className={`${styles.lesson} ${styles[lesson.color]} ${index === 0 ? styles.nextLesson : ""}`} key={lesson.time} type="button" onClick={() => setSelectedLesson(selectedLesson === lesson.time ? null : lesson.time)} aria-expanded={selectedLesson === lesson.time}>
              <time>{lesson.time}</time><span className={styles.lessonMark} /><span className={styles.lessonInfo}>{index === 0 && <small className={styles.nextLabel}>НАЙБЛИЖЧЕ ЗАНЯТТЯ</small>}<b>{lesson.name}</b><small>{lesson.place}</small>{selectedLesson === lesson.time && <small className={styles.lessonExtra}>Практичне заняття · 60 хв · курс A</small>}</span><span className={styles.chevron}>›</span>
            </button>)}
          </div>
          <div className={styles.breakRow}><span>13:00</span><span>Перерва</span><small>1 год</small></div>
          <div className={styles.tip}><span>✦</span><p><b>Гарний темп!</b><br />Усі заняття на сьогодні заплановані.</p></div>
        </>}
        {!showVoicePanel && screen === "students" && <>
          <div className={styles.dateLabel}>НАВЧАННЯ</div><h2>Мої учні</h2><p className={styles.welcome}>2 активні учні</p>
          {[["АК", "Андрій Коваль", "Курс A · 4 із 10 занять"], ["ОМ", "Олена Марченко", "Курс B · 6 із 8 занять"], ["МБ", "Максим Бондар", "Курс A · 2 із 10 занять"]].map(([initials, name, course]) => <button className={styles.studentRow} key={name} type="button" onClick={(event) => { event.currentTarget.querySelector("small")?.classList.toggle(styles.show); }}><span>{initials}</span><b>{name}<small>{course}</small></b><i>›</i></button>)}
        </>}
        {!showVoicePanel && screen === "schedule" && <>
          <div className={styles.dateLabel}>ПЛАНУВАННЯ</div><h2>Графік</h2><p className={styles.welcome}>Середа, 18 червня</p>
          <div className={styles.scheduleCard}><strong>09:00 — 10:00</strong><span>Заняття · Андрій Коваль</span><i>Зайнято</i></div><div className={styles.scheduleCard}><strong>10:00 — 11:00</strong><span>Вільний час</span><i className={styles.available}>Вільно</i></div><div className={styles.scheduleCard}><strong>11:00 — 12:00</strong><span>Заняття · Олена Марченко</span><i>Зайнято</i></div><div className={styles.scheduleCard}><strong>13:00 — 14:00</strong><span>Обідня перерва</span><i className={styles.pause}>Перерва</i></div>
        </>}
        {!showVoicePanel && screen === "more" && !morePage && <>
          <div className={styles.dateLabel}>ДОДАТКОВІ РОЗДІЛИ</div><h2>Ще</h2><p className={styles.welcome}>Профіль і корисна інформація</p>
          <div className={styles.moreList}>
            <button type="button" onClick={() => setMorePage("profile")}><span className={styles.moreIcon}><MoreIcon kind="profile" /></span><span><b>Профіль</b><small>Демонстраційні дані інструктора</small></span><i>›</i></button>
            <button type="button" onClick={() => setMorePage("settings")}><span className={styles.moreIcon}><MoreIcon kind="settings" /></span><span><b>Налаштування</b><small>Тема та вигляд застосунку</small></span><i>›</i></button>
            <button type="button" onClick={() => setMorePage("help")}><span className={styles.moreIcon}><MoreIcon kind="help" /></span><span><b>Довідка</b><small>Підказки для роботи з демо</small></span><i>›</i></button>
            <button type="button" onClick={() => setMorePage("backup")}><span className={styles.moreIcon}><MoreIcon kind="backup" /></span><span><b>Резервне копіювання</b><small>Локальні архіви та відновлення</small></span><i>›</i></button>
          </div>
        </>}
        {!showVoicePanel && screen === "more" && morePage === "profile" && <>
          <button className={styles.backButton} type="button" onClick={() => setMorePage(null)}>← Ще</button>
          <div className={styles.dateLabel}>ОБЛІКОВИЙ ЗАПИС</div><h2>Профіль</h2><div className={styles.profileCard}><div className={styles.profileAvatar}>ІК</div><h3>Іван Кравченко</h3><p>Інструктор · демопрофіль</p><div><span>Проведено занять</span><b>128</b></div><div><span>Досвід роботи</span><b>5 років</b></div></div><p className={styles.localNote}>Це демонстраційний екран. Дані вигадані.</p>
        </>}
        {!showVoicePanel && screen === "more" && morePage === "settings" && <>
          <button className={styles.backButton} type="button" onClick={() => setMorePage(null)}>← Ще</button><div className={styles.dateLabel}>ПЕРСОНАЛІЗАЦІЯ</div><h2>Налаштування</h2><div className={styles.settingRow}><span><b>Тема застосунку</b><small>Змінює оформлення демонстраційного екрана</small></span><button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "Темна" : "Світла"}</button></div><p className={styles.localNote}>Налаштування діють лише під час перегляду демо.</p>
        </>}
        {!showVoicePanel && screen === "more" && morePage === "backup" && <>
          <button className={styles.backButton} type="button" onClick={() => setMorePage(null)}>← Ще</button>
          <div className={styles.dateLabel}>ДАНІ ТА БЕЗПЕКА · ДЕМО</div><h2>Резервне копіювання</h2>
          <section className={styles.helpCard}>
            <h3>Локальні архіви</h3>
            <p>Резервні копії містять заняття, учнів, курси, оплати та налаштування. Файли не шифруються — зберігайте їх у безпечному місці.</p>
            <div className={styles.settingRow}><span><b>Автоматично після 23:00</b><small>Android може відкласти фоновий запуск.</small></span><span aria-label="Демонстраційний перемикач">●</span></div>
            <div className={styles.voiceActions}><button className={styles.secondaryAction} type="button">Створити зараз</button><button className={styles.cancelAction} type="button">Експортувати</button></div>
          </section>
          <section className={styles.voicePreview}>
            <h3>Відновлення з копії</h3>
            <div><span>Місячна копія</span><b>YYYY-MM.mibackup</b></div>
            <div><span>Щоденна копія</span><b>YYYY-MM-DD.mibackup</b></div>
          </section>
          <p className={styles.localNote}>Демоекран. Архіви та дії не створюються на сайті. У застосунку зберігаються сім останніх щоденних копій і місячні архіви.</p>
        </>}
        {!showVoicePanel && screen === "more" && morePage === "help" && <>
          <button className={styles.backButton} type="button" onClick={() => setMorePage(null)}>← Ще</button><div className={styles.dateLabel}>ДОВІДКА</div><h2>Як користуватися демо</h2><div className={styles.helpCard}><h3>Навігація</h3><p>Перемикайте основні розділи нижньою панеллю. Кнопка «Голос» показує приклад локального голосового сценарію.</p><button type="button" onClick={() => setShowHelpDetails(value => !value)}>{showHelpDetails ? "Приховати підказки" : "Показати підказки"}</button>{showHelpDetails && <p>Натисніть на картку заняття, щоб побачити додаткову інформацію. Пункти демо не створюють і не зберігають дані.</p>}</div>
        </>}
      </div>
      <nav className={styles.bottomNav} aria-label="Навігація демозастосунку">
        {navItems.map(item => item.id === "voice"
          ? <button ref={voiceButtonRef} type="button" key={item.id} className={`${styles.voiceNav} ${showVoicePanel ? styles.voiceNavActive : ""}`} onClick={openVoicePanel} aria-label="Відкрити голосове введення" aria-expanded={showVoicePanel}><span className={styles.voiceNavIcon}><MicrophoneIcon size={23} /></span><span>{item.label}</span></button>
          : <button type="button" key={item.id} className={screen === item.id && !showVoicePanel ? styles.activeNav : ""} onClick={() => selectSection(item.id)} aria-current={screen === item.id && !showVoicePanel ? "page" : undefined}><NavigationIcon screen={item.id} /><span>{item.label}</span></button>)}
      </nav>
    </div>
  );
}

export default function HomePhoneDemo({ locale = "uk" }: { locale?: "uk" | "en" }) {
  const { theme, setTheme } = usePreferences();
  const [screen, setScreen] = useState<Screen>("day");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [autoStep, setAutoStep] = useState<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const wasExpanded = useRef(false);
  const wasMobile = useRef(false);
  const autoTimerRef = useRef<number | null>(null);
  const autoRunningRef = useRef(false);
  const manualInteractionRef = useRef(false);

  function stopAutoPlay() {
    manualInteractionRef.current = true;
    if (!autoRunningRef.current) return;
    autoRunningRef.current = false;
    if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
    autoTimerRef.current = null;
    setAutoPlaying(false);
    setAutoStep(null);
  }

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches || manualInteractionRef.current) return;

    autoRunningRef.current = true;
    setAutoPlaying(true);
    setAutoStep(0);
    setScreen(autoDemoSteps[0].screen);
    let currentStep = 0;

    const scheduleNext = () => {
      autoTimerRef.current = window.setTimeout(() => {
        if (!autoRunningRef.current) return;
        currentStep = (currentStep + 1) % autoDemoSteps.length;
        const next = autoDemoSteps[currentStep];
        setAutoStep(currentStep);
        setScreen(next.screen);
        scheduleNext();
      }, autoDemoSteps[currentStep].duration);
    };

    const stopForReducedMotion = () => {
      if (!reducedMotion.matches || !autoRunningRef.current) return;
      autoRunningRef.current = false;
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
      setAutoPlaying(false);
      setAutoStep(null);
    };

    reducedMotion.addEventListener("change", stopForReducedMotion);
    scheduleNext();
    return () => {
      reducedMotion.removeEventListener("change", stopForReducedMotion);
      autoRunningRef.current = false;
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 680px)");
    const previousOverflow = document.body.style.overflow;
    const syncViewport = () => {
      setIsMobile(mobile.matches);
      document.body.style.overflow = mobile.matches && mobileOpen ? "hidden" : previousOverflow;
      if (mobile.matches && mobileOpen) mobileCloseRef.current?.focus();
      if ((mobile.matches && !mobileOpen) || (wasMobile.current && !mobile.matches)) triggerRef.current?.focus({ preventScroll: true });
      wasMobile.current = mobile.matches;
    };
    syncViewport();
    mobile.addEventListener("change", syncViewport);
    return () => {
      mobile.removeEventListener("change", syncViewport);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (expanded) document.getElementById("home-phone-close")?.focus();
    else if (wasExpanded.current) triggerRef.current?.focus({ preventScroll: true });
    wasExpanded.current = expanded;
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.getElementById("voice-title")) setExpanded(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  const isInteractive = expanded || (isMobile && mobileOpen);
  const className = [styles.phoneRoot, expanded ? styles.expanded : "", isMobile && !mobileOpen ? styles.mobileClosed : ""].filter(Boolean).join(" ");

  return localizeDemoNode(<div lang={locale} className={className}>
    <div className={styles.mobileTop}><span>Інтерактивне демо</span><button ref={mobileCloseRef} type="button" onClick={() => { stopAutoPlay(); setMobileOpen(false); }}>До головної ↑</button></div>
    <div className={styles.deviceFrame}>
      <span className={styles.camera} />
      <div className={styles.screenFrame} id="home-phone-screen" aria-hidden={!isInteractive} inert={!isInteractive}>
        <AppScreen screen={screen} setScreen={setScreen} theme={theme} setTheme={setTheme} autoVoice={autoPlaying && autoStep !== null && autoDemoSteps[autoStep].voice === true} onManualInteraction={stopAutoPlay} locale={locale} />
      </div>
      <button ref={triggerRef} className={styles.phoneTrigger} type="button" onClick={() => { stopAutoPlay(); isMobile ? setMobileOpen(true) : setExpanded(true); }} aria-label="Відкрити інтерактивне демо застосунку MotoInstructor" aria-expanded={isInteractive} aria-controls="home-phone-screen" />
    </div>
    <span className={styles.tapHint}>Натисніть, щоб дослідити <span>↗</span></span>
    {expanded && <button id="home-phone-close" className={styles.closeButton} type="button" onClick={() => { stopAutoPlay(); setExpanded(false); }} aria-label="Згорнути демо смартфон">×</button>}
    <div className={styles.mobileDisclaimer}>Вигадані дані · без підключення до облікового запису</div>
  </div>;
}
