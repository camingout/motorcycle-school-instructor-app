"use client";

import { useState } from "react";
import { usePreferences } from "./preferences-provider";
import HomePhoneDemo from "./home-phone-demo";

const instructorTools = [
  { number: "01", icon: "▦", title: "Розклад занять", text: "Плануйте робочий день, переглядайте заняття та тримайте графік під контролем." },
  { number: "02", icon: "◎", title: "Учні та історія", text: "Зберігайте інформацію про учнів і бачте історію їхніх занять в одному місці." },
  { number: "03", icon: "✓", title: "Облік занять", text: "Фіксуйте проведені заняття, відстежуйте прогрес навчання та організовуйте робочий процес." },
  { number: "04", icon: "₴", title: "Оплати", text: "Тримайте під рукою інформацію про оплати за заняття та розрахунки з учнями." },
];

const faqs = [
  { q: "Чи підійде Motoinstructor.app інструктору з водіння мотоцикла?", a: "Так. Сервіс призначений для інструкторів, які проводять практичне навчання на мотоциклах: можна організувати розклад, вести учнів та облік занять. Для роботи не обов’язково бути учасником мотошколи." },
  { q: "Чи можна користуватися Motoinstructor.app приватному інструктору?", a: "Так. Для роботи не обов’язково бути учасником мотошколи. Інструктор може організувати власний розклад і роботу з учнями самостійно." },
  { q: "Чи підходить система для мотошколи?", a: "Так. Окрім інструментів інструктора, передбачений адміністративний простір для організації роботи мотошколи та взаємодії з командою." },
  { q: "Чи можна приймати онлайн-записи від учнів?", a: "Так. Публічний віджет дає змогу учневі переглянути доступний час і залишити заявку на заняття без створення облікового запису." },
  { q: "Чи синхронізується розклад із Google Calendar?", a: "Так. Синхронізація одностороння: заняття з Motoinstructor.app передаються до вибраного Google Calendar. Зміни в Google Calendar не переносяться назад у систему." },
  { q: "Чи потрібно встановлювати програму на комп’ютер?", a: "Ні. Motoinstructor.app — вебсервіс, а основний мобільний інструмент інструктора — Android-застосунок." },
];

export default function HomePage() {
  const { theme, setTheme } = usePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <main className="marketing-home">
      <header className="mh-header" id="home-top">
        <a className="mh-brand" href="/" aria-label="Motoinstructor.app — головна">
          <span className="mh-brand-mark">M</span>
          <span>motoinstructor<span className="mh-brand-dot">.app</span></span>
        </a>
        <nav className={`mh-nav${mobileMenuOpen ? " is-open" : ""}`} id="mh-mobile-navigation" aria-label="Головна навігація">
          <a href="#possibilities">Можливості</a>
          <a href="#instructors">Інструкторам</a>
          <a href="#schools">Мотошколам</a>
          <a href="#faq">FAQ</a>
          <a href="/download">Завантажити</a>
          <a href="/en" lang="en" aria-label="English version">EN</a>
          <a className="mh-mobile-nav-login" href="/sign-in">Вхід</a>
        </nav>
        <div className="mh-header-actions">
          <button className="mh-theme-toggle" type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Увімкнути світлу тему" : "Увімкнути темну тему"}>
            {theme === "dark" ? "☀" : "☾"}
          </button>
          <a className="mh-login" href="/en" lang="en">EN</a>
          <a className="mh-login" href="/sign-in">Увійти</a>
          <a className="mh-button mh-button-small" href="/sign-in"><span className="mh-desktop-cta-label">Почати роботу</span><span className="mh-mobile-cta-label">Вхід</span><span>↗</span></a>
          <button className="mh-mobile-menu-toggle" type="button" aria-label={mobileMenuOpen ? "Закрити меню" : "Відкрити меню"} aria-expanded={mobileMenuOpen} aria-controls="mh-mobile-navigation" onClick={() => setMobileMenuOpen((open) => !open)}><span>{mobileMenuOpen ? "×" : "☰"}</span></button>
        </div>
      </header>

      <section className="mh-hero">
        <div className="mh-hero-copy">
          <span className="mh-eyebrow"><i /> ІНСТРУМЕНТ ДЛЯ ЩОДЕННОЇ РОБОТИ</span>
          <h1>Усе для роботи мотоінструктора — <em>в одному застосунку</em></h1>
          <p className="mh-hero-lead">Android-застосунок допомагає мотоінструкторам та інструкторам з водіння мотоцикла планувати практичні заняття, вести облік учнів, контролювати робочий графік та оплати. Це робоча програма для інструктора з водіння, який навчає керувати мотоциклом: користуйтеся нею самостійно або разом із мотошколою.</p>
          <div className="mh-hero-actions">
            <a className="mh-button" href="/download">Завантажити додаток <span>↓</span></a>
            <a className="mh-text-link" href="/sign-in">Почати користуватися <span>↗</span></a>
            <a className="mh-text-link" href="#possibilities">Можливості сервісу <span>↓</span></a>
          </div>
          <div className="mh-hero-note"><span>✓</span> Для приватних мотоінструкторів, інструкторів з водіння мотоцикла й команд мотошкіл</div>
        </div>
        <div className="mh-hero-visual" aria-label="Інтерфейс робочого простору Motoinstructor.app">
          <div className="mh-visual-glow" />
          <HomePhoneDemo />
          <div className="mh-float-card"><span className="mh-float-icon">✓</span><div><b>Усе за планом</b><small>Робочий день під контролем</small></div></div>
        </div>
      </section>

      <section className="mh-audience-strip">
        <div><span className="mh-strip-icon">01</span><div><b>Приватному інструктору</b><span>Власний графік та учні</span></div></div>
        <div><span className="mh-strip-icon">02</span><div><b>Інструктору мотошколи</b><span>Заняття та взаємодія з командою</span></div></div>
        <div><span className="mh-strip-icon">03</span><div><b>Власнику й адміністратору</b><span>Організація роботи школи</span></div></div>
      </section>

      <section className="mh-section" id="possibilities">
        <div className="mh-section-heading">
          <span className="mh-eyebrow">РОБОЧІ ІНСТРУМЕНТИ</span>
          <h2>Менше ручного обліку.<br /><em>Більше уваги навчанню.</em></h2>
          <p>Основні процеси інструктора з практичного навчання на мотоциклі зібрані в одному робочому просторі — від планування до обліку проведених занять.</p>
        </div>
        <div className="mh-tools-grid">
          {instructorTools.map((tool) => (
            <article className="mh-tool-card" key={tool.number}>
              <div className="mh-tool-top"><span className="mh-tool-icon">{tool.icon}</span><span>{tool.number}</span></div>
              <h3>{tool.title}</h3><p>{tool.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mh-instructor-section" id="instructors">
        <div className="mh-instructor-copy">
          <span className="mh-eyebrow">ДЛЯ ПРИВАТНОГО МОТОІНСТРУКТОРА</span>
          <h2>Ваша практика.<br /><em>Ваші правила.</em></h2>
          <p>Якщо ви працюєте інструктором з водіння мотоцикла, не потрібно вести розклад в одній таблиці, контакти — в телефоні, а проведені заняття — у нотатках. Організуйте щоденну практику та облік учнів в одному застосунку.</p>
          <ul><li>Плануйте власний графік занять</li><li>Зберігайте інформацію про учнів</li><li>Відзначайте проведені заняття</li><li>Працюйте з телефона на майданчику або між уроками</li></ul>
          <a className="mh-text-link" href="/sign-in">Створити робочий простір <span>↗</span></a>
        </div>
        <div className="mh-mobile-visual"><div className="mh-phone"><div className="mh-phone-notch" /><div className="mh-phone-label">MOTOINSTRUCTOR.APP</div><div className="mh-phone-title">Мої учні</div><div className="mh-student"><span>АК</span><div><b>Андрій К.</b><small>Практичні заняття</small></div><i>›</i></div><div className="mh-student"><span>ОМ</span><div><b>Олена М.</b><small>Курс · 4/10 занять</small></div><i>›</i></div><div className="mh-student"><span>МВ</span><div><b>Максим В.</b><small>Практичні заняття</small></div><i>›</i></div><div className="mh-phone-bottom"><span>⌂</span><span>▦</span><span>◎</span><span>☰</span></div></div></div>
      </section>

      <section className="mh-app-download">
        <div className="mh-app-download-copy">
          <span className="mh-eyebrow">МОБІЛЬНИЙ ЗАСТОСУНОК</span>
          <h2>Ваш робочий день — <em>завжди під рукою.</em></h2>
          <p>Встановіть Instructor Pro на Android, щоб керувати розкладом, учнями та заняттями просто зі смартфона — на майданчику, між уроками або в дорозі.</p>
          <a className="mh-button" href="/download">Завантажити додаток <span>↓</span></a>
          <span className="mh-app-download-note">Офіційна сторінка Android-застосунку та актуальної версії APK</span>
        </div>
        <div className="mh-app-download-mark" aria-hidden="true">
          <div className="mh-app-download-phone"><span className="mh-app-phone-notch" /><span className="mh-app-phone-brand">INSTRUCTOR PRO</span><b>Мій день</b><div><strong>4</strong><span>заняття сьогодні</span></div><i>09:00&nbsp;&nbsp; Практичне заняття</i><i>11:00&nbsp;&nbsp; Практичне заняття</i><i>15:00&nbsp;&nbsp; Практичне заняття</i></div>
          <span className="mh-app-download-orbit">ANDROID</span>
        </div>
      </section>

      <section className="mh-school-section" id="schools">
        <div className="mh-school-visual">
          <div className="mh-demo-monitor" aria-label="Приклад екрана адміністративного демопростору Motoinstructor.app">
            <div className="mh-demo-screen">
              <div className="mh-demo-browser"><span /><span /><span /><div>motoinstructor.app / demo</div></div>
              <div className="mh-demo-app">
                <aside className="mh-demo-sidebar"><b><i>M</i> Instructor Pro</b><small>ДЕМО ПРОСТІР</small><span>⌂　Огляд</span><strong>▦　Розклад занять</strong><span>♙　Учні</span><span>▤　Навчальні програми</span><span>⚙　Керування школою</span><em>ДЕМО РЕЖИМ</em></aside>
                <div className="mh-demo-dashboard">
                  <div className="mh-demo-dashboard-top"><div><small>INSTRUCTOR PRO · ДЕМО</small><b>Розклад занять</b></div><span>● Демо</span></div>
                  <div className="mh-demo-metrics"><div><small>Учні</small><b>24</b></div><div><small>Інструктори</small><b>5</b></div><div><small>Заняття сьогодні</small><b>8</b></div></div>
                  <div className="mh-demo-table"><div><b>Найближчі заняття</b><small>СЬОГОДНІ</small></div><p><time>09:00</time><strong>Андрій К.</strong><span>Інструктор 01</span><i>Заплановано</i></p><p><time>11:30</time><strong>Олена М.</strong><span>Інструктор 02</span><i>Заплановано</i></p><p><time>14:00</time><strong>Максим В.</strong><span>Інструктор 01</span><i>Заплановано</i></p></div>
                </div>
              </div>
            </div>
            <div className="mh-demo-monitor-neck" />
            <div className="mh-demo-monitor-base" />
          </div>
        </div>
        <div className="mh-school-copy">
          <span className="mh-eyebrow">ДЛЯ ВЛАСНИКІВ І АДМІНІСТРАТОРІВ МОТОШКІЛ</span>
          <h2>Коли інструкторів декілька, <em>потрібна спільна система.</em></h2>
          <p>Організуйте роботу мотошколи в єдиному просторі: керуйте командою, учнями та навчальним процесом, а інструктори працюватимуть зі своїми заняттями у звичному робочому середовищі.</p>
          <ul><li>Спільний адміністративний простір</li><li>Взаємодія адміністратора та інструкторів</li><li>Організація учнів і навчальних занять</li></ul>
        </div>
        <div className="mh-school-demo-area">
          <div className="mh-school-demo-cta">
            <b>Подивіться систему в роботі</b>
            <p>Відкриється інтерактивний демопростір: розклад занять, учні та навчальні програми на тестових даних. Реєстрація не потрібна.</p>
            <a className="mh-button" href="/demo">Переглянути демо <span>↗</span></a>
          </div>
          <a className="mh-text-link mh-school-create-link" href="/sign-in?intent=create-school">Створити простір для моєї мотошколи <span>↗</span></a>
        </div>
      </section>

      <section className="mh-integrations-section">
        <div className="mh-section-heading">
          <span className="mh-eyebrow">ПРОЦЕСИ ПОВ’ЯЗАНІ МІЖ СОБОЮ</span>
          <h2>Від першого запису<br /><em>до проведеного заняття.</em></h2>
        </div>
        <div className="mh-integration-grid">
          <article><span className="mh-integration-icon">↗</span><h3>Онлайн-запис</h3><p>Розмістіть віджет на своєму сайті, щоб учні могли переглянути доступний час і надіслати заявку на заняття.</p></article>
          <article><span className="mh-integration-icon">◷</span><h3>Google Calendar</h3><p>Синхронізуйте заняття з календарем Google та користуйтеся звичним способом планування дня.</p></article>
          <article><span className="mh-integration-icon">↔</span><h3>Єдиний робочий процес</h3><p>Поєднайте планування, роботу з учнями та облік занять замість розрізнених інструментів.</p></article>
        </div>
      </section>

      <section className="mh-how-section">
        <div className="mh-section-heading"><span className="mh-eyebrow">ПОЧАТОК РОБОТИ</span><h2>Зрозумілий шлях <em>до порядку в роботі.</em></h2></div>
        <div className="mh-steps"><article><b>01</b><h3>Створіть простір</h3><p>Почніть із власного робочого простору або налаштуйте мотошколу.</p></article><article><b>02</b><h3>Організуйте роботу</h3><p>Додайте учнів, налаштуйте графік і підготуйте робочі інструменти.</p></article><article><b>03</b><h3>Працюйте щодня</h3><p>Плануйте заняття, ведіть облік і тримайте робочі процеси під контролем.</p></article></div>
      </section>

      <section className="mh-faq-section" id="faq">
        <div className="mh-section-heading"><span className="mh-eyebrow">ПОШИРЕНІ ЗАПИТАННЯ</span><h2>Коротко про <em>Motoinstructor.app.</em></h2></div>
        <div className="mh-faq-list">{faqs.map((faq) => <details key={faq.q}><summary>{faq.q}<span>+</span></summary><p>{faq.a}</p></details>)}</div>
      </section>

      <section className="mh-final-cta">
        <span className="mh-eyebrow">MOTOINSTRUCTOR.APP</span>
        <h2>Зосередьтеся на навчанні.<br /><em>Організацію залиште системі.</em></h2>
        <p>Почніть із власної практики або підключіть мотошколу.</p>
        <div><a className="mh-button" href="/sign-in">Почати роботу <span>↗</span></a><a className="mh-cta-secondary" href="/sign-in?intent=create-school">Я представляю мотошколу</a></div>
      </section>

      <footer className="mh-footer"><a className="mh-brand" href="/"><span className="mh-brand-mark">M</span><span>motoinstructor<span className="mh-brand-dot">.app</span></span></a><span>Робочий інструмент мотоінструктора</span><a href="/sign-in">Вхід до системи</a><small>© {new Date().getFullYear()} Motoinstructor.app</small></footer>
    </main>
  );
}
