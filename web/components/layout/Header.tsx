import Link from "next/link";

import { Logo } from "@/components/layout/Logo";
import { PlainIntro } from "@/components/layout/PlainIntro";
import { ReportCta } from "@/components/layout/ReportCta";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { NAV } from "@/lib/nav";

// Brand bar: logo, the site index in three groups (ten pages), and the as-of date (always visible).
// Desktop: menus open on hover or keyboard focus. Phone: one "Menu" disclosure.
export function Header({ asOf, wide = false }: { asOf?: string; wide?: boolean }) {
  return (
    <>
    <header className="sticky top-0 z-40 bg-brand text-brand-ink">
      <div className={`mx-auto flex ${wide ? "max-w-6xl" : "max-w-5xl"} items-center justify-between gap-4 px-4 py-2.5 sm:px-5`}>
        <Link href="/" aria-label="Wattlas home" className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-lime">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
          {NAV.map((g) => (
            <div key={g.id} className="group relative">
              <button
                type="button"
                aria-haspopup="true"
                className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-brand-muted transition-colors hover:bg-white/10 hover:text-brand-ink focus-visible:bg-white/10 focus-visible:text-brand-ink focus-visible:outline-none"
              >
                {g.title}
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden className="opacity-70 transition-transform group-hover:rotate-180 group-focus-within:rotate-180">
                  <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
              <div className="invisible absolute left-0 top-full z-50 pt-2 opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                <div className="w-[22rem] rounded-[20px] border border-rule bg-paper p-2 text-ink shadow-[0_12px_40px_-12px_rgba(7,40,38,0.35)]">
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">{g.question}</p>
                  {g.items.map((it) => (
                    <Link key={it.href} href={it.href} className="block rounded-xl px-3 py-2.5 hover:bg-surface focus-visible:bg-surface focus-visible:outline-none">
                      <span className="block text-sm font-bold">{it.title}</span>
                      <span className="block text-xs leading-snug text-ink-muted">{it.text}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ))}
          <Link href="/reports" className="ml-1 rounded-full bg-lime px-3 py-1.5 text-sm font-bold text-brand-deep hover:brightness-110">Reports</Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/reports" className="hidden rounded-full bg-lime px-3 py-1 text-xs font-bold text-brand-deep sm:inline-flex lg:hidden">Reports</Link>
          {asOf && (
            <p className="figures whitespace-nowrap rounded-full bg-white/10 px-3 py-1 text-xs text-brand-muted">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-lime align-middle" aria-hidden />
              <span className="hidden sm:inline">Data as of </span>
              <span className="font-semibold text-brand-ink">{asOf}</span>
            </p>
          )}
          <details className="group/menu lg:hidden">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                <path d="M2 4h10M2 7h10M2 10h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              Menu
            </summary>
            <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-60px)] overflow-y-auto border-t border-white/10 bg-brand-deep px-4 pb-6 pt-3">
              <Link href="/reports" className="mb-2 flex items-center justify-between rounded-xl bg-lime px-3 py-2.5 text-sm font-bold text-brand-deep">Reports: quarterly market intelligence <span aria-hidden>→</span></Link>
              {NAV.map((g) => (
                <div key={g.id} className="py-2">
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-lime">{g.title}</p>
                  <div className="grid grid-cols-2 gap-1">
                    {g.items.map((it) => (
                      <Link key={it.href} href={it.href} className="rounded-xl px-2 py-2 text-sm font-semibold text-brand-ink hover:bg-white/10">
                        {it.title}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>
      </div>
      <div className="brand-line h-[3px]" aria-hidden />
    </header>
    <SectionTabs />
    <PlainIntro />
    <ReportCta />
    </>
  );
}
