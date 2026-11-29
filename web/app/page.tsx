import Link from "next/link";

import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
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
  const data = await loadExplorerData();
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
        {/* Hero */}
        <section className="brand-hero text-brand-ink">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-14 pt-12 sm:pb-20 sm:pt-16 lg:grid-cols-[1.25fr_1fr] lg:items-center">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />
                Updated daily · free · open data · AI-ready
              </p>
              <h1 className="mt-5 text-[2.5rem] leading-[1.02] sm:text-6xl lg:text-[4.2rem]">
                Germany&rsquo;s energy transition, <span className="text-lime">mapped and measured.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-brand-muted">{BRAND.description}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/monitor" className="rounded-full bg-lime px-5 py-3 text-sm font-bold text-brand-deep transition-transform hover:-translate-y-0.5">
                  Open the monitor →
                </Link>
                <Link href="/explore" className="rounded-full border border-white/25 px-5 py-3 text-sm font-bold text-brand-ink hover:bg-white/10">
                  Explore 9.6 M units
                </Link>
                <Link href="/connect" className="rounded-full border border-white/25 px-5 py-3 text-sm font-bold text-brand-ink hover:bg-white/10">
                  Ask with your AI
                </Link>
              </div>
            </div>

            {data.ok && (
              <div className="rounded-[24px] border border-white/15 bg-white/[0.06] p-6 backdrop-blur-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">Renewables in operation</p>
                <p className="figures mt-1 text-5xl font-extrabold tracking-[-0.03em]">{formatPower(total)}</p>
                <p className="figures mt-1 text-sm text-brand-muted">
                  <span className="font-semibold text-lime">+{formatPower(ytd)}</span> added in {year} so far · plus {formatPower(storage)} batteries and storage
                </p>
                <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label="Capacity mix by technology">
                  {MIX.map((m) => {
                    const v = get(m.tech)?.installed_capacity_kw ?? 0;
                    return <span key={m.tech} style={{ width: `${(v / total) * 100}%`, background: m.color }} />;
                  })}
                </div>
                <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {MIX.map((m) => (
                    <li key={m.tech} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-brand-muted">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: m.color }} aria-hidden />
                        {m.label}
                      </span>
                      <span className="figures font-semibold">{formatPower(get(m.tech)?.installed_capacity_kw ?? 0)}</span>
                    </li>
                  ))}
                </ul>
                <p className="figures mt-5 border-t border-white/10 pt-4 text-xs text-brand-muted">
                  {units.toLocaleString("en-GB")} units in the register · gross capacity · as of {asOf}. Recent months are incomplete (late registrations).
                </p>
              </div>
            )}
          </div>
        </section>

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
