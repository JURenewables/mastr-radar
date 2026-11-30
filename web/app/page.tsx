import Link from "next/link";

import { AskBox } from "@/components/home/AskBox";
import { Header } from "@/components/layout/Header";
import { VideoCard } from "@/components/ui/VideoCard";
import { loadExplorerData } from "@/lib/data";
import { loadFindings } from "@/lib/findings";
import { PLAIN_TEXT } from "@/lib/plainIntro";
import { formatDate, formatPower } from "@/lib/format";
import { BRAND, NAV } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

const MIX: { tech: string; label: string; color: string }[] = [
  { tech: "solar", label: "Solar", color: "var(--tech-solar)" },
  { tech: "wind_onshore", label: "Onshore wind", color: "var(--tech-wind-onshore)" },
  { tech: "wind_offshore", label: "Offshore wind", color: "var(--tech-wind-offshore)" },
  { tech: "biomass", label: "Biomass", color: "var(--tech-biomass)" },
  { tech: "hydro", label: "Hydro", color: "var(--tech-hydro)" },
];

const SOURCES = ["Marktstammdatenregister", "BNetzA auctions", "SMARD", "Deutscher Wetterdienst", "ENTSO-E", "Netztransparenz", "OpenStreetMap", "BKG"];

const CHAIN = [
  { n: "1", t: "Download", d: "Official bulk export, every night" },
  { n: "2", t: "Extract", d: "9.6 M units, decoded and cleaned" },
  { n: "3", t: "Build", d: "Summaries, models, checks" },
  { n: "4", t: "Publish", d: "Site, open files, MCP server" },
];

export default async function Home() {
  const [data, findings] = await Promise.all([loadExplorerData(), loadFindings()]);
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const year = data.ok ? data.manifest.as_of.slice(0, 4) : "";
  const kpis = data.ok ? data.kpis : [];
  const get = (t: string) => kpis.find((k) => k.technology === t);
  const gen = kpis.filter((k) => k.technology !== "storage");
  const total = gen.reduce((s, k) => s + k.installed_capacity_kw, 0);
  const ytd = gen.reduce((s, k) => s + k.added_capacity_kw_ytd, 0);
  const units = kpis.reduce((s, k) => s + k.installed_units, 0);
  const storage = get("storage")?.installed_capacity_kw ?? 0;

  return (
    <>
      <Header asOf={asOf} wide />
      <main className="w-full">
        {/* Hero: ask, then the findings */}
        <section className="brand-hero text-brand-ink">
          <div className="mx-auto max-w-6xl px-5 pb-12 pt-10 sm:pb-16 sm:pt-14">
            <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-end">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />
                  Updated daily · free · open data · AI-ready
                </p>
                <h1 className="mt-5 text-[2.4rem] leading-[1.02] sm:text-6xl">
                  Germany&rsquo;s energy transition, <span className="text-lime">mapped and measured.</span>
                </h1>
                <p className="mt-4 max-w-xl text-base text-brand-muted sm:text-lg">{BRAND.description}</p>
                <p className="mt-3 max-w-xl text-sm text-brand-muted"><span className="font-semibold text-lime">In plain words: </span>{PLAIN_TEXT["/"]}</p>
              </div>
              <AskBox />
            </div>

            <div className="mt-10 flex items-end justify-between gap-4">
              <h2 className="text-xl tracking-[-0.02em] sm:text-2xl">What the data shows{asOf ? <span className="ml-2 text-sm font-semibold text-brand-muted">as of {asOf}</span> : null}</h2>
              <Link href="/monitor" className="hidden text-sm font-semibold text-lime underline underline-offset-4 sm:inline">All analyses →</Link>
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {findings.map((f) => (
                <li key={f.href}>
                  <Link href={f.href} className="group flex h-full flex-col rounded-[20px] border border-white/12 bg-white/[0.06] p-5 transition-colors hover:border-white/30 hover:bg-white/[0.1]">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-lime">{f.area}</p>
                    <p className="figures mt-2 text-3xl font-extrabold tracking-[-0.03em]">{f.stat}</p>
                    <p className="text-xs text-brand-muted">{f.statLabel}</p>
                    <p className="mt-3 flex-1 text-sm leading-snug">{f.title}</p>
                    <p className="mt-3 text-xs font-semibold text-brand-muted group-hover:text-brand-ink">See the analysis <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span></p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Video */}
        <section className="border-b border-rule">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 md:grid-cols-[1.4fr_1fr] md:items-center sm:py-14">
            <VideoCard id="intro" compact />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Watch</p>
              <h2 className="mt-3 text-3xl sm:text-4xl">Wattlas in under two minutes</h2>
              <p className="mt-3 text-ink-muted">What it is, where the data comes from, and how AI agents plug in. Animated with real data, captions built in.</p>
              <Link href="/wind#deep-dive" className="mt-4 inline-block text-sm font-semibold text-accent underline underline-offset-4">Then the deep dive: how we read a wind auction (3 min) →</Link>
            </div>
          </div>
        </section>

        {/* Germany today */}
        {data.ok && (
          <section className="border-b border-rule bg-surface">
            <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 md:grid-cols-[auto_1fr] md:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Renewables in operation</p>
                <p className="figures text-5xl font-extrabold tracking-[-0.03em]">{formatPower(total)}</p>
                <p className="figures text-sm text-ink-muted"><span className="font-semibold text-accent">+{formatPower(ytd)}</span> in {year} so far · {formatPower(storage)} storage · {units.toLocaleString("en-GB")} units</p>
              </div>
              <div>
                <div className="flex h-3 overflow-hidden rounded-full bg-rule" role="img" aria-label="Capacity mix by technology">
                  {MIX.map((m) => {
                    const v = get(m.tech)?.installed_capacity_kw ?? 0;
                    return <span key={m.tech} style={{ width: `${(v / total) * 100}%`, background: m.color }} />;
                  })}
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  {MIX.map((m) => (
                    <li key={m.tech} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: m.color }} aria-hidden />
                      <span className="text-ink-muted">{m.label}</span>
                      <span className="figures font-semibold">{formatPower(get(m.tech)?.installed_capacity_kw ?? 0)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-ink-muted">Gross capacity, as of {asOf}. Recent months are incomplete (late registrations). <Link href="/explore" className="underline">Explore all units →</Link></p>
              </div>
            </div>
          </section>
        )}

        {/* Index */}
        <section className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Four questions, one atlas</p>
          <h2 className="mt-3 max-w-3xl text-3xl sm:text-5xl">Start from the question you have.</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {NAV.map((g, gi) => (
              <div key={g.id} className={`rounded-[24px] p-6 sm:p-7 ${gi === 0 ? "bg-brand text-brand-ink" : "bg-surface"}`}>
                <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${gi === 0 ? "text-lime" : "text-accent"}`}>{g.title}</p>
                <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em]">{g.question}</p>
                <ul className="mt-5 space-y-1">
                  {g.items.map((it) => (
                    <li key={it.href}>
                      <Link href={it.href} className={`group flex items-start justify-between gap-4 rounded-xl px-3 py-2.5 -mx-3 ${gi === 0 ? "hover:bg-white/10" : "hover:bg-paper"}`}>
                        <span>
                          <span className="block font-bold">{it.title}</span>
                          <span className={`block text-sm ${gi === 0 ? "text-brand-muted" : "text-ink-muted"}`}>{it.text}</span>
                        </span>
                        <span aria-hidden className="mt-0.5 transition-transform group-hover:translate-x-1">→</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* How it is built */}
        <section className="border-y border-rule bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-14 sm:py-20">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Built for people and for AI</p>
            <h2 className="mt-3 max-w-3xl text-3xl sm:text-5xl">From the official register to your screen, or your agent, every night.</h2>
            <ol className="mt-10 grid gap-3 sm:grid-cols-4">
              {CHAIN.map((c) => (
                <li key={c.n} className="rounded-[20px] border border-rule bg-paper p-5">
                  <span className="figures flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-bold text-lime">{c.n}</span>
                  <p className="mt-3 font-bold">{c.t}</p>
                  <p className="text-sm text-ink-muted">{c.d}</p>
                </li>
              ))}
            </ol>
            <div className="mt-6 grid gap-5 lg:grid-cols-3">
              <div className="rounded-[20px] bg-brand-deep p-6 text-brand-ink lg:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lime">MCP server</p>
                <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em]">Ask Claude about Germany&rsquo;s renewables.</p>
                <p className="mt-2 text-sm text-brand-muted">Typed tools for units, auctions, costs, grid and players, with sources and as-of dates in every answer. Read-only, no login.</p>
                <code className="mt-4 block overflow-x-auto rounded-xl bg-black/30 px-4 py-3 text-sm text-lime">{SITE_URL}/mcp</code>
                <Link href="/connect" className="mt-4 inline-block text-sm font-bold text-brand-ink underline decoration-lime underline-offset-4">
                  Connect in one minute →
                </Link>
              </div>
              <div className="rounded-[20px] border border-rule bg-paper p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Trust</p>
                <p className="mt-2 text-xl font-extrabold tracking-[-0.03em]">Checked at every step</p>
                <ul className="mt-3 space-y-2 text-sm text-ink-muted">
                  <li>Each station validated against a written data contract; a broken run never reaches the site.</li>
                  <li>Source and as-of date under every chart.</li>
                  <li>Open files, schema and <Link href="/llms.txt" className="underline">llms.txt</Link> for machines.</li>
                </ul>
                <Link href="/methodology" className="mt-4 inline-block text-sm font-bold text-accent">
                  Read the method →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Sources */}
        <section className="mx-auto max-w-6xl px-5 py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">Built on open data from</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {SOURCES.map((s) => (
              <li key={s} className="rounded-full border border-rule px-3.5 py-1.5 text-sm font-semibold text-ink-muted">
                {s}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs text-ink-muted">
            Source: Marktstammdatenregister{asOf ? `, as of ${asOf}` : ""}, plus Bundesnetzagentur auction results, SMARD,
            Deutscher Wetterdienst and the sources linked on each page. Gross capacity.
          </p>
        </section>
      </main>
    </>
  );
}
