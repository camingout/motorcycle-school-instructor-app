type Locale = "uk" | "en";

export default function HomeSchoolMonitor({ locale }: { locale: Locale }) {
  const en = locale === "en";

  return (
    <div
      className="mh-demo-monitor"
      aria-label={en ? "Interactive Motoinstructor.app school workspace preview" : "Інтерактивна демонстрація вебпростору Motoinstructor.app"}
    >
      <div className="mh-demo-screen">
        <div className="mh-demo-browser" aria-hidden="true">
          <span /><span /><span />
          <div>motoinstructor.app / {en ? "en/" : ""}embed/demo</div>
        </div>
        <iframe
          className="mh-demo-live-frame"
          src={`/embed/demo?locale=${locale}`}
          title={en ? "Interactive motorcycle school management demo" : "Інтерактивне демо системи керування мотошколою"}
          loading="lazy"
        />
      </div>
      <div className="mh-demo-monitor-neck" />
      <div className="mh-demo-monitor-base" />
    </div>
  );
}
