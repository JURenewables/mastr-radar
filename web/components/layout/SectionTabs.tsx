"use client";

// Tabs for pages folded under one menu entry (e.g. Economics: Returns · Wind
// costs · Solar costs). One row under the brand bar; nothing on other pages.
import Link from "next/link";
import { usePathname } from "next/navigation";

import { tabsFor } from "@/lib/nav";

export function SectionTabs() {
  const path = usePathname() ?? "";
  const item = tabsFor(path);
  if (!item?.tabs) return null;
  return (
    <nav aria-label={item.title} className="no-print mx-auto mt-4 w-full max-w-5xl px-4 sm:px-5">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[13px] [scrollbar-width:none]">
        <span className="mr-1 shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">{item.title}</span>
        {item.tabs.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.href === path ? "page" : undefined}
            className={`shrink-0 rounded-full px-3 py-1 font-semibold ${t.href === path ? "bg-ink text-paper" : "border border-rule text-ink hover:bg-surface"}`}>
            {t.title}
          </Link>
        ))}
      </div>
    </nav>
  );
}
