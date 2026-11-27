"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  const dark = ready && resolvedTheme === "dark";

  return (
    <button
      type="button"
      className={`rounded-full border border-line bg-white px-3 py-1.5 text-sm text-plum shadow-card ${className}`}
      aria-label={ready ? (dark ? "Switch to light mode" : "Switch to dark mode") : "Toggle theme"}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      suppressHydrationWarning
    >
      {ready ? (dark ? "Light" : "Dark") : "Theme"}
    </button>
  );
}
