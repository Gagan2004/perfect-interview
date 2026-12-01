"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LogOut, Plus, Sparkles } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  if (pathname === "/login" || pathname === "/register") {
    return null;
  }

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded-md px-1"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="tracking-tight">Trao Prep</span>
          </Link>
          {user && (
            <nav aria-label="Primary" className="hidden sm:flex items-center gap-1">
              <Link
                href="/"
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  pathname === "/"
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4" />
                  My Kits
                </span>
              </Link>
              <Link
                href="/new"
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  pathname === "/new"
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" />
                  New Kit
                </span>
              </Link>
            </nav>
          )}
        </div>

        {user && (
          <div className="flex items-center gap-3">
            <Link
              href="/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 sm:hidden"
            >
              <Plus className="h-4 w-4" />
              New
            </Link>
            <span className="hidden text-sm text-slate-600 md:inline">
              {user.name}
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
