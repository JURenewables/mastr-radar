"use client";

// Shared frame for all reports: cover, contents, executive summary, numbered
// exhibits with a "So what" box, chapter bands and the Wattlas back page.
// Each report decides its exhibits; this file keeps them looking the same.
import { type ReactNode, useEffect } from "react";

import { HeroScene } from "@/components/home/Illustrations";
import { Logo, LogoMark } from "@/components/layout/Logo";
import { ReportScene } from "@/components/reports/ReportScene";
import { cssVar } from "@/lib/theme";

// ---------- formatting ----------
export const ct = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "–" : v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const int = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "–" : Math.round(v).toLocaleString("en-GB"));
export const mw = (kw: number) => (kw >= 1e6 ? `${(kw / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW` : `${int(kw / 1000)} MW`);
export const gwFromMw = (v: number) => (v >= 1000 ? `${(v / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW` : `${int(v)} MW`);
export const pct = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? "–" : `${(v * 100).toLocaleString("en-GB", { maximumFractionDigits: d, minimumFractionDigits: d })}%`);
export const pp = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)} pp`;
export const sign = (v: number, d = 2, unit = "") => `${v >= 0 ? "+" : "−"}${ct(Math.abs(v), d)}${unit}`;
export const day = (d: string) => new Date(`${d.length === 7 ? `${d}-01` : d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
export const monthYear = (d: string) => new Date(`${d.length === 7 ? `${d}-01` : d}T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
export const mon = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
export const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });
export const ACCENT = () => cssVar("--accent");
export const GREY = "#94a3b8";
export function sumBy<T>(rows: T[], key: (r: T) => string, val: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + val(r));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
export const median = (xs: number[]) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

export interface EditionInfo { label: string; frozen: boolean; asOf?: string }

// ---------- numbering ----------
export interface ChapterDef { n: number; title: string; lead: string; keys: string[] }

/** Numbers the exhibits a report shows: only keys with data and in the chosen chapters, renumbered from 1. */
export function numbering(chapters: ChapterDef[], has: Record<string, boolean>, include: number[]) {
  const order = chapters.filter((c) => include.includes(c.n)).flatMap((c) => c.keys).filter((k) => has[k] ?? true);
  const shown = new Set(order);
  const chaps = chapters.filter((c) => include.includes(c.n) && c.keys.some((k) => shown.has(k)));
  const dn = (n: number) => chaps.findIndex((c) => c.n === n) + 1;
  const N = (k: string) => order.indexOf(k) + 1;
  const chapterFor = (k: string) => {
    const c = chaps.find((x) => x.keys.includes(k));
    return c && c.keys.find((x) => shown.has(x)) === k ? { n: dn(c.n), title: c.title, lead: c.lead } : undefined;
  };
  return { order, shown, chaps, dn, N, chapterFor };
}

// ---------- layout ----------
export function ChapterBand({ n, title, lead }: { n: number; title: string; lead: string }) {
  return (
    <section className="mt-14 print:mt-6">
      <div className="brand-hero flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-[18px] px-5 py-4 text-brand-ink">
        <span className="figures text-3xl font-extrabold text-lime">{n}</span>
        <h2 className="text-2xl leading-tight sm:text-3xl">{title}</h2>
        <p className="w-full text-sm text-brand-muted">{lead}</p>
      </div>
    </section>
  );
}

export function Chapter({ n, title, lead }: { n: number; title: string; lead: string }) {
  return <section className="report-chapter"><ChapterBand n={n} title={title} lead={lead} /></section>;
}

export function Exhibit({ n, kicker, title, children, sowhat, source, note, chapter, wide }: { n: number; kicker: string; title: string; children: ReactNode; sowhat: (string | false | null | undefined)[]; source: string; note?: string; chapter?: { n: number; title: string; lead: string }; wide?: boolean }) {
  const pts = sowhat.filter(Boolean) as string[];
  if (!n) return null;
  // On wide screens exhibits sit two by two in panels (see .report in globals.css
  // and ReportFlow); `wide` keeps tables, maps and multi-panel charts full width.
  return (
    <>
      {chapter && <div className="report-band print:hidden"><ChapterBand {...chapter} /></div>}
      <figure data-wide={wide ? "" : undefined} className={`report-ex report-block @container break-inside-avoid rounded-[20px] border border-rule bg-surface p-4 sm:p-5 print:mt-5 print:rounded-none print:border-0 print:bg-transparent print:p-0 ${chapter ? "" : "print:border-t-2 print:border-ink print:pt-3"}`}>
        {/* In print the band stays inside the exhibit, so it never ends a page alone. */}
        {chapter && <div className="mb-5 hidden print:block [&>section]:mt-0"><ChapterBand {...chapter} /></div>}
        <p className={`text-xs font-bold uppercase tracking-[0.14em] text-accent ${chapter ? "print:border-t-2 print:border-ink print:pt-3" : ""}`}>Exhibit {n} · {kicker}</p>
        <h3 className="mt-1 max-w-3xl text-[1.25rem] font-extrabold leading-snug tracking-[-0.02em] sm:text-[1.4rem] print:text-[17px]">{title}</h3>
        <div className="mt-3 grid gap-4 @[54rem]:grid-cols-[1fr_15rem] print:grid-cols-[1fr_12.5rem] print:gap-4">
          <div className="min-w-0">{children}</div>
          <aside className="rounded-[14px] bg-paper p-4 text-sm leading-relaxed print:bg-surface print:p-3 print:text-[11px] print:leading-snug">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">So what</p>
            <ul className="mt-2 space-y-1.5 print:space-y-1.5">
              {pts.map((p) => <li key={p} className="flex gap-2"><span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{p}</li>)}
            </ul>
          </aside>
        </div>
        <figcaption className="mt-2 text-[11px] text-ink-muted">{note && <>{note} </>}Source: {source}</figcaption>
      </figure>
    </>
  );
}

/** Pairs exhibits two by two on wide screens. An exhibit with no partner
 *  before the next full-width block (chapter band, summary, table) spans the
 *  full row, so no half-empty rows appear. Re-runs as report data loads. */
export function ReportFlow() {
  useEffect(() => {
    const run = () => {
      for (const art of document.querySelectorAll<HTMLElement>("article.report")) {
        let pending: HTMLElement | null = null;
        for (const el of Array.from(art.children) as HTMLElement[]) {
          const half = el.classList.contains("report-ex") && !el.hasAttribute("data-wide");
          if (half) {
            el.classList.remove("report-solo");
            if (pending) pending = null;
            else pending = el;
          } else {
            pending?.classList.add("report-solo");
            pending = null;
          }
        }
        pending?.classList.add("report-solo");
      }
    };
    run();
    const mo = new MutationObserver(() => run());
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  return null;
}

/** Full-page cover in the landing-page look; the last word of the title is lime. */
export function ReportCover({ kicker, title, headline, text, stats, scene, edition, footer, children }: { kicker: string; title: string; headline?: string; text: string; stats: [string, string][]; scene: string; edition?: EditionInfo; footer: string; children?: ReactNode }) {
  const w = title.split(" ");
  return (
    <header className="report-cover brand-hero relative overflow-hidden rounded-[28px] text-brand-ink print:rounded-none">
      <div className="relative z-10 flex min-h-[620px] flex-col p-6 sm:p-10 print:min-h-[265mm]">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-lime" />{edition ? `${edition.label} edition${edition.frozen && edition.asOf ? ` · data as of ${day(edition.asOf)}` : edition.frozen ? "" : " · updated daily"}` : "Wattlas report"}</span>
        </div>
        <div className="mt-12 grid flex-1 items-center gap-6 lg:grid-cols-[1.1fr_0.9fr] print:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-lime">{kicker}</p>
            <h1 className="mt-4 text-[2.6rem] leading-[1.0] sm:text-6xl">{w.slice(0, -1).join(" ")} <span className="text-lime">{w.at(-1)}</span></h1>
            {headline && <p className="mt-5 text-2xl font-extrabold sm:text-3xl">{headline}</p>}
            <p className="mt-4 max-w-md text-brand-muted">{text}</p>
            <div className="mt-6 grid max-w-md grid-cols-3 gap-2">
              {stats.map(([k, v]) => (
                <div key={k} className="rounded-[14px] bg-white/10 p-3">
                  <p className="text-[11px] text-brand-muted">{k}</p>
                  <p className="figures text-xl font-extrabold">{v}</p>
                </div>
              ))}
            </div>
          </div>
          <ReportScene scene={scene} className="mx-auto max-w-[420px]" />
        </div>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3 border-t border-white/15 pt-4 text-xs text-brand-muted">
          <span>{footer}</span>
          <span>mastr-radar.vercel.app · Updated daily</span>
        </div>
        <div className="no-print mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="rounded-full bg-lime px-4 py-2 text-sm font-bold text-brand-deep">Download PDF</button>
          {children}
        </div>
      </div>
    </header>
  );
}

export function ReportContents({ chaps, dn, N, shown, kick, execCount, howTo, about, extra }: { chaps: ChapterDef[]; dn: (n: number) => number; N: (k: string) => number; shown: Set<string>; kick: Record<string, string>; execCount: number; howTo: string[]; about: ReactNode; extra?: string }) {
  return (
    <section className="report-page mt-12">
      <div className="flex items-center gap-3"><LogoMark size={22} /><p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Contents</p></div>
      <h2 className="mt-2 text-3xl leading-tight sm:text-4xl">What is in this report</h2>
      <div className="mt-6 gap-x-10 md:columns-2 print:columns-2 [&>div]:mb-5 [&>div]:break-inside-avoid">
        <div className="border-t-2 border-ink pt-2">
          <p className="flex justify-between text-sm font-extrabold"><span>Executive summary</span><span className="text-ink-muted">{execCount} key messages</span></p>
        </div>
        {chaps.map((c) => (
          <div key={c.n} className="border-t-2 border-ink pt-2">
            <p className="text-sm font-extrabold"><span className="text-accent">{dn(c.n)}</span>&nbsp;&nbsp;{c.title}</p>
            <ul className="mt-1.5 space-y-0.5 text-[13px]">
              {c.keys.filter((k) => shown.has(k)).map((k) => (
                <li key={k} className="flex gap-2"><span className="figures w-6 shrink-0 text-ink-muted">{N(k)}</span><span>{kick[k]}</span></li>
              ))}
            </ul>
          </div>
        ))}
        <div className="border-t-2 border-ink pt-2">
          <p className="text-sm font-extrabold">Implications and appendix</p>
          <p className="mt-1.5 text-[13px]">{extra ?? "What it means · method, sources and caveats"}</p>
        </div>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2 print:grid-cols-2">
        <div className="rounded-[18px] bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">How to read this report</p>
          <ul className="mt-3 space-y-2 text-[13px] leading-snug">
            <li><b>Title = finding.</b> Every exhibit states its conclusion in the headline.</li>
            <li><b>So what.</b> The grey box says what the finding means for developers, IPPs and investors.</li>
            {howTo.map((h) => <li key={h}>{h}</li>)}
          </ul>
        </div>
        <div className="brand-hero rounded-[18px] p-5 text-brand-ink">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-lime">About the data</p>
          <div className="mt-3 text-[13px] leading-snug text-brand-muted">{about}</div>
          <p className="mt-3 text-[12px] font-semibold text-lime">mastr-radar.vercel.app/reports</p>
        </div>
      </div>
    </section>
  );
}

export function ExecSummary({ title, items, asideTitle, aside }: { title: string; items: { h: string; t: string; ex: number }[]; asideTitle: string; aside: [string, string, string][] }) {
  return (
    <section className="report-page mt-12">
      <div className="flex items-center gap-3"><LogoMark size={22} /><p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Executive summary</p></div>
      <h2 className="mt-2 max-w-3xl text-3xl leading-tight sm:text-4xl">{title}</h2>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_15rem] print:grid-cols-[1fr_13rem]">
        <ol className="divide-y divide-rule border-y border-rule">
          {items.map((e, k) => (
            <li key={e.h} className="grid grid-cols-[2rem_1fr_auto] items-baseline gap-x-3 py-3">
              <span className="figures text-xl font-extrabold text-accent">{k + 1}</span>
              <div>
                <p className="font-extrabold leading-snug">{e.h}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{e.t}</p>
              </div>
              <span className="figures whitespace-nowrap text-[11px] font-semibold text-ink-muted">Ex. {e.ex}</span>
            </li>
          ))}
        </ol>
        <aside className="self-start rounded-[18px] bg-surface p-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">{asideTitle}</p>
          <dl className="mt-2 divide-y divide-rule text-sm">
            {aside.map(([k, v, dl]) => (
              <div key={k} className="flex items-baseline justify-between gap-2 py-1.5">
                <dt className="text-[12px] text-ink-muted">{k}</dt>
                <dd className="text-right"><span className="figures font-extrabold">{v}</span>{dl && <span className="figures block text-[10px] text-ink-muted">{dl}</span>}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </section>
  );
}

export function Implications({ title, items }: { title: string; items: [string, string][] }) {
  return (
    <section className="report-block mt-10 break-inside-avoid rounded-[20px] border-2 border-ink p-5 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Implications</p>
      <h3 className="mt-1 text-2xl font-extrabold tracking-[-0.02em]">{title}</h3>
      <ul className="mt-4 grid gap-3 text-sm leading-relaxed md:grid-cols-2">
        {items.map(([k, v]) => <li key={k}><b>{k}:</b> {v}</li>)}
      </ul>
    </section>
  );
}

export function Appendix({ title, children, notes }: { title: string; children?: ReactNode; notes: string[] }) {
  return (
    <section className="mt-12 print:mt-6">
      <div className="break-inside-avoid">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Appendix</p>
        <h2 className="mt-1 text-3xl">{title}</h2>
        {children}
      </div>
      <ul className="mt-5 list-disc space-y-1 pl-5 text-[12px] leading-snug text-ink-muted print:columns-2 print:gap-6">
        {notes.map((n) => <li key={n}>{n}</li>)}
      </ul>
    </section>
  );
}

/** Last page of every report: what Wattlas is, and the motto. */
export function BackPage() {
  return (
    <section className="report-back brand-hero relative mt-12 overflow-hidden rounded-[28px] text-brand-ink print:mt-0 print:break-before-page print:rounded-none">
      <div className="relative z-10 grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] print:min-h-[250mm] print:grid-cols-[1.2fr_0.8fr]">
        <div className="flex flex-col">
          <Logo />
          <p className="mt-10 text-sm font-bold uppercase tracking-[0.16em] text-lime">Our motto</p>
          <p className="mt-2 text-[2.2rem] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-5xl">Good decisions need <span className="text-lime">good data.</span></p>
          <p className="mt-6 max-w-lg text-brand-muted">
            Wattlas is the atlas of Germany&apos;s energy transition: official registers and open data, cleaned and joined every night, and
            turned into maps, charts, tables and reports for energy companies, developers, investors and consultancies. Every figure has a
            source line and an as-of date.
          </p>
          <ul className="mt-6 grid max-w-lg gap-2 text-sm sm:grid-cols-2">
            {[
              ["Build-out", "Every unit in the Marktstammdatenregister, on a map and over time"],
              ["Auctions", "Every wind and solar round, winner, price and turbine since 2019"],
              ["Profitability", "Returns of awarded projects against hurdle rates"],
              ["Transactions", "Who sells, who buys, and at what price"],
              ["Grid and data centres", "Grid operators, redispatch, flows, large consumers and siting"],
              ["Open data and AI", "All files as CSV, JSON and Parquet, and an MCP server for your AI"],
            ].map(([k, v]) => (
              <li key={k} className="rounded-[14px] bg-white/10 p-3"><b className="block text-brand-ink">{k}</b><span className="text-[12px] text-brand-muted">{v}</span></li>
            ))}
          </ul>
          <p className="mt-auto pt-8 text-sm text-brand-muted">
            <b className="text-brand-ink">mastr-radar.vercel.app</b> · reports at /reports · datasheets at /downloads
          </p>
          <p className="mt-2 text-[11px] text-brand-muted">Data: © Bundesnetzagentur (Marktstammdatenregister, auction results), DL-DE-BY-2.0, and the sources named in each exhibit; processed by Wattlas. Model results are estimates, not investment advice.</p>
        </div>
        <div className="flex items-center"><HeroScene className="mx-auto w-full max-w-[380px]" /></div>
      </div>
    </section>
  );
}

/** Small table used in several reports. */
export function MiniTable({ head, rows, right = [] }: { head: string[]; rows: (string | number)[][]; right?: number[] }) {
  return (
    <div className="overflow-x-auto rounded-[16px] border border-rule">
      <table className="figures w-full text-[12px]">
        <thead className="border-b border-rule bg-surface text-xs text-ink-muted"><tr>{head.map((h, i) => <th key={h} className={`px-3 py-2 ${right.includes(i) ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, k) => (
            <tr key={k} className="border-b border-rule/60 last:border-0">{r.map((c, i) => <td key={i} className={`px-3 py-1.5 ${right.includes(i) ? "text-right" : ""}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
