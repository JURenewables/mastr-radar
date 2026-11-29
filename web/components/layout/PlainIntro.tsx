"use client";

// "In plain words": a short explanation of each page for readers outside the
// energy industry. Shown under the brand bar on every page (not sticky).
import { usePathname } from "next/navigation";

import { PLAIN_TEXT as TEXT } from "@/lib/plainIntro";

export function PlainIntro() {
  const path = usePathname() ?? "/";
  const text = TEXT[path];
  if (!text || path === "/") return null;
  return (
    <div className="border-b border-rule bg-surface">
      <div className="mx-auto flex max-w-5xl flex-col items-start gap-1.5 px-5 py-3 text-sm leading-snug sm:flex-row sm:gap-3">
        <span className="mt-0.5 shrink-0 self-start whitespace-nowrap rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">In plain words</span>
        <p className="text-ink-muted">{text}</p>
      </div>
    </div>
  );
}

