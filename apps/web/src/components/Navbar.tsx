"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LogOut, Plus, Sparkles } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { ThemeToggle } from "@/components/ThemeToggle";

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  if (pathname === "/login" || pathname === "/register") {
    return null;
  }

  return (
    <header className="no-print sticky top-0 z-30 border-b border-subtle bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-5">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1.5 font-semibold text-ink transition hover:opacity-90"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-solid text-white shadow-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base tracking-tight">Trao Prep</span>
          </Link>

          {user && (
            <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
              <Link
                href="/"
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  pathname === "/"
                    ? "bg-accent-soft text-accent"
                    : "text-ink-secondary hover:bg-elevated hover:text-ink"
                }`}
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                My Kits
              </Link>
              <Link
                href="/new"
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  pathname === "/new"
                    ? "bg-accent-soft text-accent"
                    : "text-ink-secondary hover:bg-elevated hover:text-ink"
                }`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Kit
              </Link>
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          {user && (
            <>
              <Link
                href="/new"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent-solid px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-accent-hover sm:hidden"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New
              </Link>
              <span className="hidden rounded-lg bg-elevated px-2.5 py-1 text-xs font-medium text-ink-secondary md:inline">
                {user.name}
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-strong bg-surface px-3 py-2 text-xs font-medium text-ink-secondary shadow-sm transition hover:bg-elevated hover:text-ink"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
