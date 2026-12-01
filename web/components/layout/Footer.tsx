import Link from "next/link";

import { Logo } from "@/components/layout/Logo";
import { BRAND, NAV } from "@/lib/nav";

// Required on every page (CLAUDE.md, contract v1.1 station 4): licence link,
// "Data processed by …" and a link to the methodology page.
export function Footer() {
  return (
    <footer className="mt-auto bg-brand-deep text-brand-muted">
      <div className="brand-line h-[3px]" aria-hidden />
      <div className="mx-auto max-w-6xl px-5 py-10">
        <div className="grid gap-8 md:grid-cols-[1.3fr_repeat(4,1fr)]">
          <div>
            <Link href="/" className="text-brand-ink">
              <Logo />
            </Link>
            <p className="mt-3 max-w-xs text-sm">{BRAND.tagline}. Free, open and updated every day.</p>
          </div>
          {NAV.map((g) => (
            <div key={g.id}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-lime">{g.title}</p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {g.items.map((it) => (
                  <li key={it.href}>
                    <Link href={it.href} className="hover:text-brand-ink">
                      {it.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>
            Data:{" "}
            <a href="https://www.govdata.de/dl-de/by-2-0" className="underline decoration-white/30 underline-offset-2 hover:text-brand-ink">
              © Bundesnetzagentur, DL-DE-BY-2.0
            </a>
            , © GeoBasis-DE / BKG and the sources on each page. Data processed by Wattlas.
          </p>
          <span className="flex gap-4">
            <Link href="/methodology" className="underline decoration-white/30 underline-offset-2 hover:text-brand-ink">
              Methodology
            </Link>
            <Link href="/sources" className="underline decoration-white/30 underline-offset-2 hover:text-brand-ink">
              Data sources
            </Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
