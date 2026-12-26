"use client";

import { useEffect } from "react";

type Theme = "light" | "dark";
type Locale = "uk" | "en";

export default function DemoEmbedThemeSync({ initialTheme, locale }: { initialTheme: Theme; locale: Locale }) {
  useEffect(() => {
    const applyTheme = (theme: Theme) => {
      document.documentElement.dataset.theme = theme;
      document.body.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    };

    document.documentElement.lang = locale;
    const storedTheme = localStorage.getItem("instructor-pro-theme");
    applyTheme(storedTheme === "dark" || storedTheme === "light" ? storedTheme : initialTheme);

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== "motoinstructor-theme") return;
      if (event.data.theme !== "light" && event.data.theme !== "dark") return;
      applyTheme(event.data.theme);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [initialTheme, locale]);

  return null;
}
