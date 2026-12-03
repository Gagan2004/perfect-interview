"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeContext";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, mounted, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-3 py-2 text-xs font-medium text-ink-secondary shadow-sm transition hover:bg-elevated hover:text-ink active:scale-[0.98]"
    >
      {!mounted ? (
        <span className="h-4 w-4 rounded-full bg-elevated" aria-hidden="true" />
      ) : isDark ? (
        <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
      )}
      {!compact && mounted && (
        <span className="hidden sm:inline">{isDark ? "Light" : "Dark"}</span>
      )}
    </button>
  );
}
