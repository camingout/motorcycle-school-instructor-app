"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "../preferences-provider";

const tools = [
  { number: "01", icon: "▦", title: "Lesson schedule", text: "Plan your workday, review upcoming lessons and keep your calendar organised." },
  { number: "02", icon: "◎", title: "Students & history", text: "Keep student details and lesson history together in one convenient place." },
  { number: "03", icon: "✓", title: "Lesson tracking", text: "Record completed lessons and keep track of each student's training progress." },
  { number: "04", icon: "₴", title: "Payments", text: "Keep an overview of lesson payments and what has been settled." },
];
const faqs = [
  ["Can independent motorcycle instructors use Motoinstructor.app?", "Yes. You do not need to belong to a motorcycle school. You can organise your own schedule and manage your students independently."],
  ["Is it suitable for motorcycle schools?", "Yes. Alongside instructor tools, the platform includes an administrative workspace for organising a school's team, students and training process."],
  ["Can students book lessons online?", "Yes. The booking widget lets students view available time slots and send a booking request without creating an account."],
  ["Does it sync with Google Calendar?", "Yes. Sync is one-way: lessons from Motoinstructor.app are sent to your selected Google Calendar. Changes made in Google Calendar are not synced back."],
  ["Do I need to install software on my computer?", "No. The service is web-based, while the instructor's primary mobile work tool is the Android app."],
];

export default function EnglishHomeClient() {
  const { theme, setTheme } = usePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => { document.documentElement.lang = "en"; }, []);

  return (
    <main className="marketing-home">
      <header className="mh-header">
        <a className="mh-brand" href="/"><span className="mh-brand-mark">M</span><span>motoinstructor<span className="mh-brand-dot">.app</span></span></a>
        <nav className={`mh-nav${mobileMenuOpen ? " is-open" : ""}`} id="mh-mobile-navigation" aria-label="Main navigation">
          <a href="#features">Features</a><a href="#instructors">Instructors</a><a href="#schools">Motorcycle schools</a><a href="#faq">FAQ</a><a href="/en/download">Download</a><a className="mh-mobile-nav-login" href="/">Українська</a><a className="mh-mobile-nav-login" href="/sign-in">Sign in</a>
        </nav>
        <div className="mh-header-actions">
          <button className="mh-theme-toggle" type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>{theme === "dark" ? "☀" : "☾"}</button>
          <a className="mh-login" href="/">UA</a><a className="mh-button mh-button-small" href="/sign-in"><span className="mh-desktop-cta-label">Get started</span><span className="mh-mobile-cta-label">Sign in</span><span>↗</span></a><button className="mh-mobile-menu-toggle" type="button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} aria-controls="mh-mobile-navigation" onClick={() => setMobileMenuOpen((open) => !open)}><span>{mobileMenuOpen ? "×" : "☰"}</span></button>
        </div>
      </header>

      <section className="mh-hero">
        <div className="mh-hero-copy">
          <span className="mh-eyebrow"><i /> YOUR EVERYDAY WORK TOOL</span>
          <h1>Everything a motorcycle instructor needs — <em>in one app</em></h1>
          <p className="mh-hero-lead">The Android app helps you plan lessons, manage students, organise your schedule and track payments. Work independently or as part of a motorcycle school — keep your day-to-day work under control with Motoinstructor.app.</p>
          <div className="mh-hero-actions"><a className="mh-button" href="/sign-in">Get started <span>↗</span></a><a className="mh-text-link" href="#features">Explore features <span>↓</span></a></div>
          <div className="mh-hero-note"><span>✓</span> For independent instructors and motorcycle school teams</div>
        </div>
        <div className="mh-hero-visual" aria-label="Illustrative Motoinstructor.app schedule interface">
          <div className="mh-visual-glow" /><div className="mh-device">
            <div className="mh-device-top"><span>ILLUSTRATIVE INTERFACE</span><span className="mh-live-dot" /></div>
            <div className="mh-device-date">TODAY · SCHEDULE</div><div className="mh-device-heading">My day</div>
            <div className="mh-device-summary"><div><b>4</b><span>lessons</span></div><div><b>2</b><span>students</span></div><div><b>1</b><span>free slot</span></div></div>
            <div className="mh-timeline">
              <div className="mh-time-row"><time>09:00</time><div className="mh-lesson-card"><b>Practical lesson</b><span>Andrew · Training area</span></div></div>
              <div className="mh-time-row"><time>11:00</time><div className="mh-lesson-card is-active"><b>Practical lesson</b><span>Olivia · Road practice</span></div></div>
              <div className="mh-time-row"><time>13:00</time><div className="mh-free-slot">Available</div></div>
              <div className="mh-time-row"><time>15:00</time><div className="mh-lesson-card"><b>Practical lesson</b><span>Max · Training area</span></div></div>
            </div>
            <div className="mh-device-bottom"><span>motoinstructor.app</span><span>● Calendar sync</span></div>
          </div>
          <div className="mh-float-card"><span className="mh-float-icon">✓</span><div><b>Day organised</b><small>Your workday at a glance</small></div></div>
        </div>
      </section>

      <section className="mh-audience-strip">
        <div><span className="mh-strip-icon">01</span><div><b>Independent instructors</b><span>Your schedule and students</span></div></div>
        <div><span className="mh-strip-icon">02</span><div><b>School instructors</b><span>Assigned lessons and teamwork</span></div></div>
        <div><span className="mh-strip-icon">03</span><div><b>School owners & admins</b><span>Organise school operations</span></div></div>
      </section>

      <section className="mh-section" id="features">
        <div className="mh-section-heading"><span className="mh-eyebrow">TOOLS FOR YOUR WORKDAY</span><h2>Less admin. <em>More time for teaching.</em></h2><p>Bring the essential parts of your work together — from planning lessons to keeping track of completed sessions.</p></div>
        <div className="mh-tools-grid">{tools.map(tool => <article className="mh-tool-card" key={tool.number}><div className="mh-tool-top"><span className="mh-tool-icon">{tool.icon}</span><span>{tool.number}</span></div><h3>{tool.title}</h3><p>{tool.text}</p></article>)}</div>
      </section>

      <section className="mh-instructor-section" id="instructors">
        <div className="mh-instructor-copy"><span className="mh-eyebrow">FOR INDEPENDENT MOTORCYCLE INSTRUCTORS</span><h2>Your practice.<br /><em>Your way.</em></h2><p>No more keeping your schedule in one spreadsheet, student contacts on your phone and completed lessons in random notes. Organise your daily work in one app.</p><ul><li>Plan your own lesson schedule</li><li>Keep student information in one place</li><li>Record completed lessons</li><li>Work from your phone between sessions or at the training area</li></ul><a className="mh-text-link" href="/sign-in">Create your workspace <span>↗</span></a></div>
        <div className="mh-mobile-visual"><div className="mh-phone"><div className="mh-phone-notch" /><div className="mh-phone-label">MOTOINSTRUCTOR.APP</div><div className="mh-phone-title">My students</div><div className="mh-student"><span>AK</span><div><b>Andrew K.</b><small>Practical lessons</small></div><i>›</i></div><div className="mh-student"><span>OM</span><div><b>Olivia M.</b><small>Course · 4/10 lessons</small></div><i>›</i></div><div className="mh-student"><span>MV</span><div><b>Max W.</b><small>Practical lessons</small></div><i>›</i></div><div className="mh-phone-bottom"><span>⌂</span><span>▦</span><span>◎</span><span>☰</span></div></div></div>
      </section>

      <section className="mh-app-download">
        <div className="mh-app-download-copy">
          <span className="mh-eyebrow">MOBILE APP</span>
          <h2>Your workday — <em>always within reach.</em></h2>
          <p>Install Instructor Pro on Android to manage your schedule, students and lessons right from your phone — at the training area, between sessions or on the go.</p>
          <a className="mh-button" href="/en/download">Download the app <span>↓</span></a>
          <span className="mh-app-download-note">Official Android app page with the latest available APK release</span>
        </div>
        <div className="mh-app-download-mark" aria-hidden="true">
          <div className="mh-app-download-phone"><span className="mh-app-phone-notch" /><span className="mh-app-phone-brand">INSTRUCTOR PRO</span><b>My day</b><div><strong>4</strong><span>lessons today</span></div><i>09:00&nbsp;&nbsp; Practical lesson</i><i>11:00&nbsp;&nbsp; Practical lesson</i><i>15:00&nbsp;&nbsp; Practical lesson</i></div>
          <span className="mh-app-download-orbit">ANDROID</span>
        </div>
      </section>

      <section className="mh-school-section" id="schools">
        <div className="mh-school-visual"><div className="mh-admin-card"><div className="mh-admin-top"><span>MOTORCYCLE SCHOOL · WORKSPACE</span><span>● ACTIVE</span></div><h3>Team & training</h3><div className="mh-admin-stats"><div><b>Instructors</b><strong>Team</strong></div><div><b>Students</b><strong>Training</strong></div><div><b>Schedule</b><strong>Lessons</strong></div></div><div className="mh-admin-line"><span>Instructor</span><span>Assigned lessons</span><span>Status</span></div><div className="mh-admin-row"><b>Instructor 01</b><span>On schedule</span><i>Active</i></div><div className="mh-admin-row"><b>Instructor 02</b><span>On schedule</span><i>Active</i></div></div></div>
        <div className="mh-school-copy"><span className="mh-eyebrow">FOR MOTORCYCLE SCHOOL OWNERS & ADMINS</span><h2>When you have a team, <em>you need one shared system.</em></h2><p>Organise your motorcycle school's operations in one workspace. Coordinate instructors, students and training, while instructors manage their lessons in a familiar working environment.</p><ul><li>A shared administrative workspace</li><li>Coordination between admins and instructors</li><li>Organised students and training sessions</li></ul><a className="mh-button mh-button-outline" href="/sign-in?intent=create-school">For my motorcycle school <span>↗</span></a></div>
      </section>

      <section className="mh-integrations-section"><div className="mh-section-heading"><span className="mh-eyebrow">CONNECTED WORKFLOWS</span><h2>From the first booking<br /><em>to the completed lesson.</em></h2></div><div className="mh-integration-grid">
        <article><span className="mh-integration-icon">↗</span><h3>Online booking</h3><p>Add the booking widget to your website so students can check available times and send a lesson request.</p></article>
        <article><span className="mh-integration-icon">◷</span><h3>Google Calendar</h3><p>Sync lessons to Google Calendar and keep using the calendar you already know.</p></article>
        <article><span className="mh-integration-icon">↔</span><h3>One workflow</h3><p>Connect scheduling, student management and lesson tracking instead of relying on scattered tools.</p></article>
      </div></section>

      <section className="mh-how-section"><div className="mh-section-heading"><span className="mh-eyebrow">GETTING STARTED</span><h2>A clear path to <em>better organised work.</em></h2></div><div className="mh-steps">
        <article><b>01</b><h3>Create your workspace</h3><p>Start with your own instructor workspace or set up a motorcycle school.</p></article>
        <article><b>02</b><h3>Set up your workflow</h3><p>Add students, organise your schedule and prepare your work tools.</p></article>
        <article><b>03</b><h3>Get to work</h3><p>Plan lessons, track your work and keep everyday tasks under control.</p></article>
      </div></section>

      <section className="mh-faq-section" id="faq"><div className="mh-section-heading"><span className="mh-eyebrow">FREQUENTLY ASKED QUESTIONS</span><h2>About <em>Motoinstructor.app.</em></h2></div><div className="mh-faq-list">{faqs.map(([q,a]) => <details key={q}><summary>{q}<span>+</span></summary><p>{a}</p></details>)}</div></section>

      <section className="mh-final-cta"><span className="mh-eyebrow">MOTOINSTRUCTOR.APP</span><h2>Focus on teaching.<br /><em>Let the system handle the routine.</em></h2><p>Start with your own instructor practice or bring your motorcycle school on board.</p><div><a className="mh-button" href="/sign-in">Get started <span>↗</span></a><a className="mh-cta-secondary" href="/sign-in?intent=create-school">I represent a motorcycle school</a></div></section>
      <footer className="mh-footer"><a className="mh-brand" href="/"><span className="mh-brand-mark">M</span><span>motoinstructor<span className="mh-brand-dot">.app</span></span></a><span>A practical workspace for motorcycle instructors</span><a href="/">Українська</a><small>© {new Date().getFullYear()} Motoinstructor.app</small></footer>
    </main>
  );
}
