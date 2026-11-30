"use client";

// Picture band under the brand bar on every page: three cartoon icons, one short
// line, and the plain-words explanation one tap away (for readers outside the industry).
import { usePathname } from "next/navigation";

import { IconBlob } from "@/components/home/Illustrations";
import { PAGE_ART, PLAIN_TEXT as TEXT } from "@/lib/plainIntro";

export function PlainIntro() {
  const path = usePathname() ?? "/";
  const text = TEXT[path];
  const art = PAGE_ART[path];
  if (!text || path === "/") return null;
  return (
    <div className="border-b border-rule bg-surface">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-5 py-4 sm:gap-6 sm:py-5">
        {art && (
          <div className="flex shrink-0 -space-x-3" aria-hidden>
            {art.icons.map((n, i) => (
              <span key={n} className="rounded-[20px] bg-paper p-0.5 shadow-sm" style={{ transform: `rotate(${(i - 1) * 6}deg)` }}>
                <IconBlob name={n} size={i === 1 ? "md" : "sm"} />
              </span>
            ))}
          </div>
        )}
        <div className="min-w-0">
          {art && <p className="text-base font-bold leading-snug sm:text-lg">{art.short}</p>}
          <details className="group mt-1">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-accent [&::-webkit-details-marker]:hidden">
              In plain words <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
            </summary>
            <p className="mt-1.5 text-sm text-ink-muted">{text}</p>
          </details>
        </div>
      </div>
    </div>
  );
}
