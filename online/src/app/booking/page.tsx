import BookingForm from "./booking-form";

export default function BookingPage() {
  return (
    <main className="shell booking-shell">
      <a className="back" href="/">← Instructor Pro</a>
      <section className="booking-intro">
        <span className="eyebrow">INSTRUCTOR PRO • ONLINE</span>
        <h1>Запишіться на заняття</h1>
        <p>Оберіть зручний день і час та залиште контактні дані. Інструктор зможе підтвердити заявку після підключення онлайн-сервісу.</p>
      </section>
      <BookingForm />
      <p className="demo-disclaimer">Демонстраційний режим: години нижче умовні. Форма не надсилає заявку та не зберігає персональні дані.</p>
    </main>
  );
}
