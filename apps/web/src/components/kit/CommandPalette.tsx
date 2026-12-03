"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Command, Moon, Printer, Search, Sun, X } from "lucide-react";
import { useTheme } from "@/components/ThemeContext";
import type { KitData } from "@/lib/types";

export interface PaletteAction {
  id: string;
  label: string;
  category: string;
  hint?: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  kit,
  sectionActions,
  onJumpToMockQuestion,
  onPrint,
}: {
  open: boolean;
  onClose: () => void;
  kit: KitData;
  sectionActions: Array<{ id: string; label: string; group: string; onSelect: () => void }>;
  onJumpToMockQuestion: (qId: string) => void;
  onPrint: () => void;
}) {
  const [query, setQuery] = useState("");
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const actions = useMemo<PaletteAction[]>(() => {
    const items: PaletteAction[] = [
      ...sectionActions.map((s) => ({
        id: `sec-${s.id}`,
        label: s.label,
        category: s.group,
        onSelect: () => {
          s.onSelect();
          onClose();
        },
      })),
      ...kit.questions.map((q) => ({
        id: `q-${q.id}`,
        label: `${q.id}: ${q.prompt}`,
        category: `Mock Coach · ${q.category}`,
        hint: `Diff ${q.difficulty}`,
        onSelect: () => {
          onJumpToMockQuestion(q.id);
          onClose();
        },
      })),
      {
        id: "action-theme",
        label: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        category: "Preferences",
        onSelect: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: "action-print",
        label: "Print 1-Page Cheat Sheet",
        category: "Export",
        onSelect: () => {
          onPrint();
          onClose();
        },
      },
    ];

    if (!query.trim()) return items.slice(0, 12);
    const q = query.toLowerCase();
    return items
      .filter(
        (it) =>
          it.label.toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [sectionActions, kit.questions, query, theme, toggleTheme, onJumpToMockQuestion, onPrint, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-16 backdrop-blur-sm sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-subtle px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to section, question (q1), or action..."
            className="w-full bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-muted hover:bg-elevated hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {actions.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">
              No matching sections or questions.
            </p>
          ) : (
            <ul className="space-y-1">
              {actions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={item.onSelect}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition hover:bg-elevated"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.id === "action-theme" ? (
                        theme === "dark" ? (
                          <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 shrink-0 text-accent" />
                        )
                      ) : item.id === "action-print" ? (
                        <Printer className="h-3.5 w-3.5 shrink-0 text-accent" />
                      ) : (
                        <Command className="h-3.5 w-3.5 shrink-0 text-muted" />
                      )}
                      <span className="truncate font-medium text-ink">{item.label}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {item.hint && (
                        <span className="font-mono text-[10px] text-muted">{item.hint}</span>
                      )}
                      <span className="rounded-md bg-elevated px-2 py-0.5 text-[10px] font-medium text-muted">
                        {item.category}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-subtle bg-elevated/50 px-4 py-2 text-[11px] text-muted">
          <span>Click any item to jump immediately</span>
          <span className="kbd-chip">Esc to close</span>
        </div>
      </div>
    </div>
  );
}
