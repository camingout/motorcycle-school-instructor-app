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
  return (
    <main className="home-page">
      <header className="home-header">
        <a className="home-brand" href="/" aria-label="Instructor Pro — головна">
          <span className="home-brand-mark" aria-hidden="true">IP</span>
          <span>Instructor <b>Pro</b></span>
        </a>
        <nav className="home-nav" aria-label="Головна навігація">
          <a href="#features">Можливості</a>
          <a href="#audience">Для кого</a>
          <a href="#how-it-works">Як це працює</a>
        </nav>
        <a className="home-login" href="/sign-in">Вхід <span aria-hidden="true">↗</span></a>
      </header>

      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="home-eyebrow">РОЗКЛАД · ЗАНЯТТЯ · КЛІЄНТИ</span>
          <h1>Ваш час — для людей.<br /><em>Рутину беремо на себе.</em></h1>
          <p>Instructor Pro — простий робочий простір для інструкторів і фахівців, які проводять індивідуальні заняття за записом. Плануйте графік, ведіть облік уроків і контролюйте оплати в одному місці.</p>
          <div className="home-hero-actions">
            <a className="home-primary" href="#features">Можливості платформи <span aria-hidden="true">→</span></a>
            <a className="home-secondary" href="#audience">Кому підійде</a>
          </div>
          <div className="home-proof"><span className="home-proof-dot" /> Створено на основі реальної щоденної роботи інструктора</div>
        </div>
        <div className="home-hero-art" aria-label="Інструктор проводить індивідуальне заняття з учнем" role="img">
          <div className="hero-scene-glow" />
          <div className="hero-scene-orbit orbit-one" />
          <div className="hero-scene-orbit orbit-two" />
          <div className="hero-person person-instructor"><i className="person-head" /><i className="person-body" /><i className="person-arm" /></div>
          <div className="hero-person person-learner"><i className="person-head" /><i className="person-body" /><i className="person-arm" /></div>
          <div className="hero-session-card"><span>НАСТУПНЕ ЗАНЯТТЯ</span><b>Практичне заняття</b><small>10:30 · 60 хв</small><i>✓ Заплановано</i></div>
          <div className="hero-art-label"><b>Instructor Pro</b><span>Порядок у вашому робочому дні</span></div>
        </div>
      </section>

      <section className="home-section" id="features">
        <div className="home-section-heading"><span>МОЖЛИВОСТІ ПЛАТФОРМИ</span><p>Усе необхідне для організації погодинних занять</p></div>
        <div className="home-feature-grid">
          {features.map((feature) => (
            <article className="home-feature-card" key={feature.number}>
              <div className="home-feature-icon" aria-hidden="true">{feature.icon}</div>
              <span className="home-feature-number">{feature.number}</span>
              <h2>{feature.title}</h2>
              <p>{feature.description}</p>
              <span className={feature.available ? "home-status available" : "home-status planned"}><i />{feature.status}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section home-audience-section" id="audience">
        <div className="home-section-heading"><span>ДВА ПРОСТІ СЦЕНАРІЇ</span><p>Повноцінний робочий простір для фахівця — простий запис для учня</p></div>
        <div className="home-audience-grid">
          <article className="home-audience-card professionals">
            <div className="audience-symbol" aria-hidden="true">⌘</div>
            <div><span className="home-card-kicker">КАБІНЕТ ІНСТРУКТОРА</span><h2>Усе керування — в одному місці</h2>
              <ul><li>Ведіть розклад і базу учнів</li><li>Контролюйте заняття та оплати</li><li>Налаштовуйте послуги й доступний час</li></ul>
            </div>
          </article>
          <article className="home-audience-card students">
            <div className="audience-symbol" aria-hidden="true">↗</div>
            <div><span className="home-card-kicker">ПУБЛІЧНИЙ ВІДЖЕТ ЗАПИСУ</span><h2>Учню не потрібен акаунт</h2>
              <ul><li>Оберіть вільну дату й час</li><li>Залиште ім’я та контактний номер</li><li>Вкажіть email за бажанням для нагадувань</li></ul>
            </div>
          </article>
        </div>
      </section>

      <section className="home-section home-how" id="how-it-works">
        <div className="home-section-heading"><span>ЯК ЦЕ ПРАЦЮЄ</span><p>Просто почати. Легко підтримувати порядок.</p></div>
        <div className="home-steps">
          <article><b>01</b><h3>Налаштуйте графік</h3><p>Вкажіть послуги, тривалість занять і доступний для запису час.</p></article>
          <article><b>02</b><h3>Приймайте записи</h3><p>Учень обирає дату у віджеті та залишає контакти — без реєстрації.</p></article>
          <article><b>03</b><h3>Ведіть облік</h3><p>Керуйте записами, відзначайте проведені заняття та контролюйте оплати.</p></article>
        </div>
      </section>

      <section className="home-benefits">
        <div className="home-section-heading"><span>ПРИНЦИПИ INSTRUCTOR PRO</span></div>
        <div className="home-benefit-grid">
          {benefits.map((benefit) => <article key={benefit.title}><span aria-hidden="true">{benefit.icon}</span><h3>{benefit.title}</h3><p>{benefit.text}</p></article>)}
        </div>
      </section>

      <section className="home-directory" id="directory">
        <div><span className="home-eyebrow">ВАША СПЕЦІАЛІЗАЦІЯ — ВАШ ВИБІР</span><h2>Один інструмент для різних напрямків навчання</h2><p>Від практичного водіння до спорту, творчості та приватного викладання. Instructor Pro починає з реальних потреб інструкторів, а його гнучка основа дозволить підтримувати різні види погодинних занять.</p></div>
        <span className="directory-coming">Розвиваємо платформу</span>
      </section>

      <footer className="home-footer">
        <a className="home-brand footer-brand" href="/"><span className="home-brand-mark">IP</span><span>Instructor <b>Pro</b></span></a>
        <span>Простий порядок у погодинних заняттях</span>
        <a href="/sign-in">Вхід</a>
        <small>© {new Date().getFullYear()} Instructor Pro</small>
      </footer>
    </main>
  );
}
