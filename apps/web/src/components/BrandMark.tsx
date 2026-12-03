import React from "react";

export function BrandMark({ size = "md" }: { size?: "sm" | "md" }) {
  const dim = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  return (
    <span
      className={`inline-flex ${dim} shrink-0 items-center justify-center border border-accent-solid/20 bg-accent-solid text-white shadow-sm`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-4 w-4"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 6h14" />
        <path d="M12 6v13" />
        <path d="M8 19h8" />
        <circle cx="17.5" cy="14.5" r="2" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}
