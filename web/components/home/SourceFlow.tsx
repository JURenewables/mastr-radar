// "Where the data comes from": sources → the nightly Wattlas chain → pages.
// Used on the landing page and at the top of /sources.
import Link from "next/link";

import { IconBlob } from "@/components/home/Illustrations";
import { SOURCE_GROUPS } from "@/lib/sources";

const ALL_COUNT = SOURCE_GROUPS.reduce((n, g) => n + g.sources.length, 0);

const SHORT: Record<string, string> = {
  mastr: "Marktstammdatenregister",
  bkg: "BKG boundaries",
  "bnetza-wind": "Wind auctions",
  "bnetza-solar": "Solar auctions",
  "dwd-wind": "DWD wind atlas",
  "dwd-radiation": "DWD radiation",
  "dwd-stations": "DWD stations",
  smard: "SMARD",
  netztransparenz: "Netztransparenz",
  entsoe: "ENTSO-E",
  "osm-grid": "OpenStreetMap grid",
  "gas-h2": "Gas & H₂ networks",
  costs: "Cost studies",
  scenarios: "Targets & scenarios",
  ariadne: "Ariadne price path",
  coc: "Cost of capital",
  deals: "Deal announcements",
  companies: "Company reports",
  "energy-charts": "Energy-Charts check",
};

const STEPS = [
  { n: "1", t: "Download", d: "Fetch the registers and files, resume if the server drops" },
  { n: "2", t: "Check & clean", d: "One table, English names, IDs as keys; stop if anything breaks" },
  { n: "3", t: "Combine", d: "Link auctions to turbines, add wind and sun, group companies" },
  { n: "4", t: "Publish", d: "Small open files with an as-of date, for the site and your AI" },
];

const OUT = [
  { href: "/monitor", label: "Maps & build-out" },
  { href: "/wind", label: "Auctions & winners" },
  { href: "/players", label: "Competitor pipeline" },
  { href: "/transactions", label: "Transactions" },
  { href: "/repowering", label: "Repowering targets" },
  { href: "/profitability", label: "Profitability" },
  { href: "/grid", label: "Grid & flows" },
  { href: "/explore", label: "Explorer & CSV" },
  { href: "/connect", label: "Your AI (MCP)" },
];

function Arrow() {
  return (
    <div aria-hidden className="flex items-center justify-center py-1 lg:px-1 lg:py-0">
      <svg viewBox="0 0 40 24" className="h-6 w-10 rotate-90 text-accent lg:rotate-0">
        <path d="M2 12 H32" stroke="currentColor" strokeWidth="3" strokeDasharray="4 5" strokeLinecap="round" className="w-flow" />
        <path d="M28 5 L37 12 L28 19" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function SourceFlow({ compact = false }: { compact?: boolean }) {
  return (
    <div className="grid items-stretch gap-2 lg:grid-cols-[1.25fr_auto_1fr_auto_0.9fr]">
      {/* Sources */}
      <div className="rounded-[24px] border border-rule bg-surface p-4 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{ALL_COUNT} open sources</p>
        <ul className="mt-3 space-y-3">
          {SOURCE_GROUPS.map((g) => (
            <li key={g.id} className="flex gap-3">
              <span className="shrink-0"><IconBlob name={g.icon} size="sm" /></span>
              <div className="min-w-0">
                <p className="text-sm font-bold">{g.title}</p>
                <p className="mt-1 flex flex-wrap gap-1">
                  {g.sources.map((s) => (
                    <Link key={s.id} href={`/sources#${s.id}`} className="rounded-full px-2 py-0.5 text-[12px] font-semibold hover:underline" style={{ background: `color-mix(in srgb, ${g.tint} 18%, transparent)` }}>
                      {SHORT[s.id] ?? s.name}
                    </Link>
                  ))}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <Arrow />
      {/* The chain */}
      <div className="brand-hero flex flex-col rounded-[24px] p-4 text-brand-ink sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lime">Wattlas · every night</p>
        <ol className="mt-3 flex-1 space-y-2.5">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-3">
              <span className="figures flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime text-sm font-extrabold text-brand-deep">{s.n}</span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">{s.t}</span>
                {!compact && <span className="block text-[12px] leading-snug text-brand-muted">{s.d}</span>}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[12px] text-brand-muted">Each step is checked against a written contract; a broken step never reaches the site.</p>
      </div>
      <Arrow />
      {/* What you see */}
      <div className="rounded-[24px] border border-rule bg-surface p-4 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">What you see</p>
        <ul className="mt-3 grid grid-cols-2 gap-1.5 lg:grid-cols-1">
          {OUT.map((o) => (
            <li key={o.href}>
              <Link href={o.href} className="block rounded-[14px] border border-rule bg-paper px-3 py-2 text-sm font-semibold hover:border-accent">
                {o.label} <span aria-hidden className="text-accent">→</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] text-ink-muted">A source line and an as-of date under every chart.</p>
      </div>
    </div>
  );
}

