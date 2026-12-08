const features = [
  {
    number: "01",
    icon: "▦",
    title: "Розклад інструктора",
    description: "Заняття, учні, курси та оплати — в одному зручному робочому просторі.",
    status: "Вже доступно",
    available: true,
  },
  {
    number: "02",
    icon: "✓",
    title: "Онлайн-запис",
    description: "Учні зможуть обирати послугу та вільний час на публічній сторінці інструктора або мотошколи.",
    status: "У розробці",
    available: false,
  },
  {
    number: "03",
    icon: "◎",
    title: "Сторінка та віджет",
    description: "Власна сторінка для презентації послуг і форма запису для вашого сайту.",
    status: "У планах",
    available: false,
  },
];

const benefits = [
  { icon: "◇", title: "Зручно", text: "Усе необхідне для роботи — в одному місці" },
  { icon: "◷", title: "Ефективно", text: "Менше рутини, більше часу на навчання" },
  { icon: "▣", title: "Сучасно", text: "Працюйте з телефона або комп’ютера" },
  { icon: "↗", title: "Розвиток", text: "Можливість залучати нових учнів" },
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
        <a className="home-login" href="/sign-in">Вхід інструктора <span aria-hidden="true">↗</span></a>
      </header>

      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="home-eyebrow">ПЛАНУВАННЯ · КОНТРОЛЬ · РОЗВИТОК</span>
          <h1>Навчання водінню.<br /><em>Без зайвої рутини.</em></h1>
          <p>Instructor Pro — платформа для інструкторів, мотошкіл та тих, хто хоче навчитися їздити впевнено й безпечно.</p>
          <div className="home-hero-actions">
            <a className="home-primary" href="#features">Можливості платформи <span aria-hidden="true">→</span></a>
            <a className="home-secondary" href="#audience">Дізнатися більше</a>
          </div>
          <div className="home-proof"><span className="home-proof-dot" /> Інструменти для професійного навчання</div>
        </div>
        <div className="home-hero-art" aria-label="Ілюстрація мотоцикліста на дорозі" role="img">
          <div className="hero-sun" />
          <div className="hero-mountain mountain-back" />
          <div className="hero-mountain mountain-front" />
          <div className="hero-road"><span /></div>
          <div className="hero-rider">
            <div className="rider-helmet" />
            <div className="rider-body" />
            <div className="rider-arm" />
            <div className="rider-bike"><span className="bike-wheel wheel-one" /><span className="bike-wheel wheel-two" /><span className="bike-frame" /><span className="bike-light" /></div>
          </div>
          <div className="hero-art-label"><b>Instructor Pro</b><span>Твій простір для розвитку</span></div>
        </div>
      </section>

      <section className="home-section" id="features">
        <div className="home-section-heading"><span>МОЖЛИВОСТІ ПЛАТФОРМИ</span><p>Усе для організації навчання — в одному сервісі</p></div>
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
        <div className="home-section-heading"><span>ДЛЯ КОГО INSTRUCTOR PRO</span><p>Корисний кожному учаснику навчального процесу</p></div>
        <div className="home-audience-grid">
          <article className="home-audience-card students">
            <div className="audience-symbol" aria-hidden="true">♙</div>
            <div><span className="home-card-kicker">ДЛЯ УЧНІВ</span><h2>Знайдіть свого інструктора</h2>
              <ul><li>Знаходьте мотошколи та інструкторів</li><li>Переглядайте інформацію про навчання</li><li>Обирайте зручний час для занять</li></ul>
            </div>
          </article>
          <article className="home-audience-card professionals">
            <div className="audience-symbol" aria-hidden="true">⌘</div>
            <div><span className="home-card-kicker">ДЛЯ ПРОФЕСІОНАЛІВ</span><h2>Розвивайте свою справу</h2>
              <ul><li>Ведіть розклад, учнів та оплату</li><li>Керуйте записами й заявками</li><li>Залучайте клієнтів через каталог</li></ul>
            </div>
          </article>
        </div>
      </section>

      <section className="home-section home-how" id="how-it-works">
        <div className="home-section-heading"><span>ЯК ЦЕ ПРАЦЮЄ</span><p>Просто для учнів. Зручно для інструкторів.</p></div>
        <div className="home-steps">
          <article><b>01</b><h3>Професіонал реєструється</h3><p>Інструктор або мотошкола створює робочий простір.</p></article>
          <article><b>02</b><h3>Створює публічну сторінку</h3><p>За бажанням дозволяє показувати себе в каталозі.</p></article>
          <article><b>03</b><h3>Учень знаходить навчання</h3><p>Переходить на сторінку та надсилає заявку на заняття.</p></article>
        </div>
      </section>

      <section className="home-benefits">
        <div className="home-section-heading"><span>ЧОМУ INSTRUCTOR PRO</span></div>
        <div className="home-benefit-grid">
          {benefits.map((benefit) => <article key={benefit.title}><span aria-hidden="true">{benefit.icon}</span><h3>{benefit.title}</h3><p>{benefit.text}</p></article>)}
        </div>
      </section>

      <section className="home-directory" id="directory">
        <div><span className="home-eyebrow">ЗНАЙДИ СВОЄ НАВЧАННЯ</span><h2>Мотошколи та інструктори — в одному місці</h2><p>Публічний каталог об’єднає тих, хто хоче навчати, і тих, хто шукає навчання. Участь у каталозі — лише за згодою інструктора або організації.</p></div>
        <span className="directory-coming">Каталог готується до запуску</span>
      </section>

      <footer className="home-footer">
        <a className="home-brand footer-brand" href="/"><span className="home-brand-mark">IP</span><span>Instructor <b>Pro</b></span></a>
        <span>Платформа для професійного навчання водінню</span>
        <a href="/sign-in">Вхід інструктора</a>
        <small>© {new Date().getFullYear()} Instructor Pro</small>
      </footer>
    </main>
  );
}
