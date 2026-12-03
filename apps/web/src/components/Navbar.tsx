"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LogOut, Plus } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { BrandMark } from "@/components/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  if (pathname === "/login" || pathname === "/register") {
    return null;
  }

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "";

  return (
    <header className="no-print sticky top-0 z-30 border-b border-subtle bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex min-h-[40px] items-center gap-2.5 rounded-xl px-1 font-semibold text-ink transition hover:opacity-85"
          >
            <BrandMark size="sm" />
            <span className="font-display text-lg font-semibold tracking-tight">
              Trao Prep
            </span>
          </Link>

          {user && (
            <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
              <Link
                href="/"
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                  pathname === "/"
                    ? "bg-accent-soft text-accent"
                    : "text-ink-secondary hover:bg-elevated hover:text-ink"
                }`}
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Dossiers
              </Link>
              <Link
                href="/new"
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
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
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-accent-solid px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-accent-hover sm:hidden"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New
              </Link>
              <div
                className="hidden items-center gap-2 rounded-xl border border-subtle bg-surface px-2.5 py-1 md:inline-flex"
                title={user.email}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft font-mono text-xs font-semibold text-accent">
                  {initials || "U"}
                </span>
                <span className="text-sm font-medium text-ink-secondary">{user.name}</span>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink-secondary shadow-sm transition hover:bg-elevated hover:text-ink"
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
