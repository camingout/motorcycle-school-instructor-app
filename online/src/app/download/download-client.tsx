"use client";

import { useEffect } from "react";
import { usePreferences } from "../preferences-provider";
import PublicSiteHeader from "../public-site-header";
import type { AndroidRelease } from "./release-data";
import DownloadContent from "./download-content";

type Props = {
  locale: "uk" | "en";
  latest: AndroidRelease | null;
  history: AndroidRelease[];
};

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

function trackApkDownload(release: AndroidRelease, locale: "uk" | "en") {
  if (typeof window === "undefined") return;

  const transactionId = `apk-download-${release.buildNumber}-${crypto.randomUUID()}`;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: "purchase",
    ecommerce: {
      transaction_id: transactionId,
      value: 0,
      currency: "UAH",
      items: [{
        item_id: `instructor-pro-android-${release.buildNumber}`,
        item_name: "Instructor Pro Android APK",
        item_variant: release.version,
        item_category: "software",
        price: 0,
        quantity: 1,
      }],
    },
    language: locale,
    download_type: "apk",
  });
}

function formatSize(bytes: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "unit", unit: "megabyte", maximumFractionDigits: 1 }).format(bytes / 1_000_000);
}

function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export default function DownloadClient({ locale, latest, history }: Props) {
  const { theme } = usePreferences();
  const en = locale === "en";

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const text = en ? {
    eyebrow: "ANDROID APP · OFFICIAL RELEASE",
    title: "Instructor Pro — Android app for motorcycle instructors",
    lead: "A mobile work app for motorcycle instructors: plan lessons, manage student records, track course progress and keep your daily schedule organized.",
    stable: "Latest stable version",
    download: "Download APK",
    unavailable: "The first public stable release is being prepared. Please check back soon.",
    version: "Version",
    build: "Build",
    updated: "Published",
    size: "Download size",
    checksum: "SHA-256 checksum",
    requirements: "How to install",
    step1: "Download the APK file to your Android phone.",
    step2: "Open the downloaded file. If prompted, allow your browser or file manager to install apps from this source.",
    step3: "Tap Install. Your existing app data is preserved when updating an installation signed with the same key.",
    history: "Stable release history",
    noHistory: "No stable releases have been published yet.",
    language: "Українська",
    signIn: "Sign in",
    footer: "A work tool for motorcycle instructors and schools.",
    dark: "Switch to light theme",
    light: "Switch to dark theme",
  } : {
    eyebrow: "ANDROID-ЗАСТОСУНОК · ОФІЦІЙНИЙ РЕЛІЗ",
    title: "Instructor Pro — застосунок для мотоінструктора",
    lead: "Мобільний застосунок для мотоінструктора: плануйте розклад занять, ведіть облік учнів і проведених уроків, контролюйте прогрес курсів та організовуйте робочий день.",
    stable: "Остання стабільна версія",
    download: "Завантажити APK",
    unavailable: "Перший публічний стабільний реліз готується. Завітайте трохи пізніше.",
    version: "Версія",
    build: "Збірка",
    updated: "Опубліковано",
    size: "Розмір файлу",
    checksum: "Контрольна сума SHA-256",
    requirements: "Як встановити",
    step1: "Завантажте APK-файл на свій Android-смартфон.",
    step2: "Відкрийте завантажений файл. Якщо система попросить, дозвольте браузеру або файловому менеджеру встановлювати програми з цього джерела.",
    step3: "Натисніть «Встановити». Під час оновлення версії з тим самим ключем підпису дані застосунку збережуться.",
    history: "Історія стабільних версій",
    noHistory: "Стабільних релізів поки що немає.",
    language: "English",
    signIn: "Увійти",
    footer: "Робочий інструмент для мотоінструкторів і мотошкіл.",
    dark: "Увімкнути світлу тему",
    light: "Увімкнути темну тему",
  };

  return (
    <main className="marketing-home download-page">
      <PublicSiteHeader locale={locale} currentPage="download" />

      <section className="download-hero">
        <div className="download-hero-copy">
          <span className="mh-eyebrow"><i /> {text.eyebrow}</span>
          <h1>{text.title}</h1>
          <p className="download-lead">{text.lead}</p>
          {latest ? (
            <div className="download-release-card" id="download-release">
              <div className="download-app-icon">M</div>
              <div className="download-release-main">
                <span className="download-stable-label">● {text.stable}</span>
                <h2>Instructor Pro</h2>
                <p>{text.version} {latest.version} · {text.build} {latest.buildNumber}</p>
                <p className="download-release-meta">{formatSize(latest.sizeBytes, en ? "en" : "uk")} · {formatDate(latest.publishedAt, en ? "en" : "uk")}</p>
              </div>
              <a className="mh-button download-button" href={latest.downloadUrl} download onClick={() => trackApkDownload(latest, locale)}>
                <span>↓</span> {text.download}
              </a>
            </div>
          ) : (
            <div className="download-empty-state" id="download-release"><span className="download-empty-icon">↻</span><p>{text.unavailable}</p></div>
          )}
        </div>
        <div className="download-visual" aria-hidden="true">
          <img
            className="download-hero-screen"
            src={`/download/screens/hero-${locale === "en" ? "en-" : ""}${theme === "dark" ? "dark" : "light"}.svg`}
            alt=""
            width="420"
            height="680"
          />
        </div>
      </section>

      <DownloadContent locale={locale} />

      {latest && (
        <section className="download-details">
          <div className="download-details-main">
            <span className="mh-eyebrow">{text.stable}</span>
            <h2>{text.version} {latest.version}</h2>
            <dl className="download-metadata">
              <div><dt>{text.build}</dt><dd>{latest.buildNumber}</dd></div>
              <div><dt>{text.updated}</dt><dd>{formatDate(latest.publishedAt, en ? "en" : "uk")}</dd></div>
              <div><dt>{text.size}</dt><dd>{formatSize(latest.sizeBytes, en ? "en" : "uk")}</dd></div>
            </dl>
            <details className="download-checksum"><summary>{text.checksum}</summary><code>{latest.sha256}</code></details>
          </div>
          <div className="download-install">
            <h3>{text.requirements}</h3>
            <ol><li>{text.step1}</li><li>{text.step2}</li><li>{text.step3}</li></ol>
          </div>
        </section>
      )}

      <section className="download-history">
        <div className="mh-section-heading">
          <span className="mh-eyebrow">RELEASES</span>
          <h2>{text.history}</h2>
        </div>
        {history.length ? (
          <div className="download-history-list">
            {history.map((release) => (
              <article className="download-history-item" key={release.metadataUrl}>
                <div><b>Instructor Pro {release.version}</b><span>{text.build} {release.buildNumber} · {formatDate(release.publishedAt, en ? "en" : "uk")} · {formatSize(release.sizeBytes, en ? "en" : "uk")}</span></div>
                <a href={release.downloadUrl} download aria-label={`${text.download}: ${release.version}`} onClick={() => trackApkDownload(release, locale)}>↓</a>
              </article>
            ))}
          </div>
        ) : <p className="download-no-history">{text.noHistory}</p>}
      </section>

      <footer className="mh-footer">
        <a className="mh-brand" href={en ? "/en" : "/"}><span className="mh-brand-mark">M</span><span>motoinstructor<span className="mh-brand-dot">.app</span></span></a>
        <small>{text.footer}</small>
        <a className="mh-text-link" href="/sign-in">{text.signIn} ↗</a>
      </footer>
    </main>
  );
}
