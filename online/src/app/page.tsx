"use client";
import { usePreferences } from "./preferences-provider";

const features = [
  {
    number: "01",
    icon: "▦",
    title: "Розклад і записи",
    description: "Плануйте погодинні заняття, керуйте записами та бачте свій робочий день.",
    status: "Вже доступно",
    available: true,
  },
  {
    number: "02",
    icon: "✓",
    title: "Облік занять",
    description: "Фіксуйте проведені, перенесені й скасовані заняття та контролюйте оплати.",
    status: "Вже доступно",
    available: true,
  },
  {
    number: "03",
    icon: "◎",
    title: "Запис через віджет",
    description: "Дайте учням змогу самостійно обрати час і залишити контакти — без створення акаунта.",
    status: "Наступний етап",
    available: false,
  },
];

const benefits = [
  { icon: "◇", title: "Просто", text: "Зрозумілий інструмент без зайвих налаштувань" },
  { icon: "◷", title: "Ефективно", text: "Менше адміністративної рутини щодня" },
  { icon: "▣", title: "Зручно", text: "Працюйте з телефона або комп’ютера" },
  { icon: "↗", title: "Гнучко", text: "Підлаштовуйте послуги під свою спеціалізацію" },
];

export default function HomePage() {
  const { t, theme, setTheme, language, setLanguage } = usePreferences();
  return (
    <main className="home-page">
      <header className="home-header">
        <a className="home-brand" href="/" aria-label={language === "uk" ? "Instructor Pro — головна" : "Instructor Pro — home"}>
          <span className="home-brand-mark" aria-hidden="true">IP</span>
          <span>Instructor <b>Pro</b></span>
        </a>
        <nav className="home-nav" aria-label={language === "uk" ? "Головна навігація" : "Main navigation"}>
          <a href="#features">{t("Можливості")}</a>
          <a href="#audience">{t("Для кого")}</a>
          <a href="#how-it-works">{t("Як це працює")}</a>
        </nav>
        <div className="home-header-actions">
          <div className="home-preference-controls" aria-label="Appearance and language">
            <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? (language === "uk" ? "Увімкнути світлу тему" : "Switch to light theme") : (language === "uk" ? "Увімкнути темну тему" : "Switch to dark theme")}>
              <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>{theme === "dark" ? (language === "uk" ? "Світла" : "Light") : (language === "uk" ? "Темна" : "Dark")}
            </button>
            <button type="button" onClick={() => setLanguage(language === "uk" ? "en" : "uk")} aria-label={language === "uk" ? "Switch to English" : "Перемкнути на українську"}>{language === "uk" ? "EN" : "УКР"}</button>
          </div>
          <a className="home-login" href="/sign-in">{t("Вхід")} <span aria-hidden="true">↗</span></a>
          <a className="home-login" href="/sign-in?intent=create-school">{t("Створити мотошколу")} <span aria-hidden="true">→</span></a>
        </div>
      </header>

      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="home-eyebrow">{t("РОЗКЛАД · ЗАНЯТТЯ · КЛІЄНТИ")}</span>
          <h1>{t("Ваш час — для людей.")}<br /><em>{t("Рутину беремо на себе.")}</em></h1>
          <p>{t("Instructor Pro — простий робочий простір для інструкторів і фахівців, які проводять індивідуальні заняття за записом. Плануйте графік, ведіть облік уроків і контролюйте оплати в одному місці.")}</p>
          <div className="home-hero-actions">
            <a className="home-primary" href="#features">{t("Можливості платформи")} <span aria-hidden="true">→</span></a>
            <a className="home-secondary" href="#audience">{t("Кому підійде")}</a>
          </div>
          <div className="home-proof"><span className="home-proof-dot" /> {t("Створено на основі реальної щоденної роботи інструктора")}</div>
        </div>

      </section>

      <section className="home-section" id="features">
        <div className="home-section-heading"><span>{t("МОЖЛИВОСТІ ПЛАТФОРМИ")}</span><p>{t("Усе необхідне для організації погодинних занять")}</p></div>
        <div className="home-feature-grid">
          {features.map((feature) => (
            <article className="home-feature-card" key={feature.number}>
              <div className="home-feature-icon" aria-hidden="true">{feature.icon}</div>
              <span className="home-feature-number">{feature.number}</span>
              <h2>{t(feature.title)}</h2>
              <p>{t(feature.description)}</p>
              <span className={feature.available ? "home-status available" : "home-status planned"}><i />{t(feature.status)}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section home-audience-section" id="audience">
        <div className="home-section-heading"><span>{t("ДВА ПРОСТІ СЦЕНАРІЇ")}</span><p>{t("Повноцінний робочий простір для фахівця — простий запис для учня")}</p></div>
        <div className="home-audience-grid">
          <article className="home-audience-card professionals">
            <div className="audience-symbol" aria-hidden="true">⌘</div>
            <div><span className="home-card-kicker">{t("КАБІНЕТ ІНСТРУКТОРА")}</span><h2>{t("Усе керування — в одному місці")}</h2>
              <ul><li>{t("Ведіть розклад і базу учнів")}</li><li>{t("Контролюйте заняття та оплати")}</li><li>{t("Налаштовуйте послуги й доступний час")}</li></ul>
            </div>
          </article>
          <article className="home-audience-card students">
            <div className="audience-symbol" aria-hidden="true">↗</div>
            <div><span className="home-card-kicker">{t("ПУБЛІЧНИЙ ВІДЖЕТ ЗАПИСУ")}</span><h2>{t("Учню не потрібен акаунт")}</h2>
              <ul><li>{t("Оберіть вільну дату й час")}</li><li>{t("Залиште ім’я та контактний номер")}</li><li>{t("Вкажіть email за бажанням для нагадувань")}</li></ul>
            </div>
          </article>
        </div>
      </section>

      <section className="home-section home-how" id="how-it-works">
        <div className="home-section-heading"><span>{t("ЯК ЦЕ ПРАЦЮЄ")}</span><p>{t("Просто почати. Легко підтримувати порядок.")}</p></div>
        <div className="home-steps">
          <article><b>01</b><h3>{t("Налаштуйте графік")}</h3><p>{t("Вкажіть послуги, тривалість занять і доступний для запису час.")}</p></article>
          <article><b>02</b><h3>{t("Приймайте записи")}</h3><p>{t("Учень обирає дату у віджеті та залишає контакти — без реєстрації.")}</p></article>
          <article><b>03</b><h3>{t("Ведіть облік")}</h3><p>{t("Керуйте записами, відзначайте проведені заняття та контролюйте оплати.")}</p></article>
        </div>
      </section>

      <section className="home-benefits">
        <div className="home-section-heading"><span>{t("ПРИНЦИПИ INSTRUCTOR PRO")}</span></div>
        <div className="home-benefit-grid">
          {benefits.map((benefit) => <article key={t(benefit.title)}><span aria-hidden="true">{benefit.icon}</span><h3>{t(benefit.title)}</h3><p>{t(benefit.text)}</p></article>)}
        </div>
      </section>

      <section className="home-directory" id="directory">
        <div><span className="home-eyebrow">{t("ВАША СПЕЦІАЛІЗАЦІЯ — ВАШ ВИБІР")}</span><h2>{t("Один інструмент для різних напрямків навчання")}</h2><p>{t("Від практичного водіння до спорту, творчості та приватного викладання. Instructor Pro починає з реальних потреб інструкторів, а його гнучка основа дозволить підтримувати різні види погодинних занять.")}</p></div>
        <span className="directory-coming">{t("Розвиваємо платформу")}</span>
      </section>

      <footer className="home-footer">
        <a className="home-brand footer-brand" href="/"><span className="home-brand-mark">IP</span><span>Instructor <b>Pro</b></span></a>
        <span>{t("Простий порядок у погодинних заняттях")}</span>
        <a href="/sign-in">{t("Вхід")}</a>
        <small>© {new Date().getFullYear()} Instructor Pro</small>
      </footer>
    </main>
  );
}
