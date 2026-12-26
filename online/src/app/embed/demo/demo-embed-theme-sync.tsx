"use client";

import { useEffect } from "react";

type Theme = "light" | "dark";

export default function DemoEmbedThemeSync({ initialTheme }: { initialTheme: Theme }) {
  useEffect(() => {
    const applyTheme = (theme: Theme) => {
      document.documentElement.dataset.theme = theme;
      document.body.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    };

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
  }, [initialTheme]);

  return null;
}
