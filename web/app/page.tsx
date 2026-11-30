import Link from "next/link";

import { AskBox } from "@/components/home/AskBox";
import { HeroScene, TileIcon } from "@/components/home/Illustrations";
import { Header } from "@/components/layout/Header";
import { VideoCard } from "@/components/ui/VideoCard";
import { loadExplorerData } from "@/lib/data";
import { loadFindings } from "@/lib/findings";
import { formatDate, formatPower } from "@/lib/format";

const MIX: { tech: string; label: string; color: string }[] = [
  { tech: "solar", label: "Solar", color: "var(--tech-solar)" },
  { tech: "wind_onshore", label: "Onshore wind", color: "var(--tech-wind-onshore)" },
  { tech: "wind_offshore", label: "Offshore wind", color: "var(--tech-wind-offshore)" },
  { tech: "biomass", label: "Biomass", color: "var(--tech-biomass)" },
  { tech: "hydro", label: "Hydro", color: "var(--tech-hydro)" },
];

const SOURCES = ["Marktstammdatenregister", "BNetzA auctions", "SMARD", "Deutscher Wetterdienst", "ENTSO-E", "Netztransparenz", "OpenStreetMap", "BKG"];


const TILES: { href: string; icon: string; title: string; text: string; tint: string }[] = [
  { href: "/monitor", icon: "map", title: "Build-out map", text: "37 years, one map", tint: "var(--accent)" },
  { href: "/wind", icon: "wind", title: "Wind", text: "Auctions, winners, turbines", tint: "var(--tech-wind-onshore)" },
  { href: "/solar", icon: "solar", title: "Solar", text: "Parks, rooftops, batteries", tint: "var(--tech-solar)" },
  { href: "/outlook", icon: "outlook", title: "Outlook", text: "Targets to 2045", tint: "var(--accent)" },
  { href: "/repowering", icon: "repower", title: "Repowering", text: "Old turbines, new ones", tint: "var(--tech-wind-onshore)" },
  { href: "/costs/wind", icon: "costs", title: "Costs & returns", text: "What it costs, what it earns", tint: "var(--tech-solar)" },
  { href: "/players", icon: "players", title: "Players", text: "Who builds the most", tint: "var(--lime)" },
  { href: "/grid", icon: "grid", title: "Grid", text: "Bottlenecks and flows", tint: "var(--tech-hydro)" },
  { href: "/hubs", icon: "hubs", title: "Hubs", text: "Where it all meets", tint: "var(--tech-storage)" },
  { href: "/datacentres", icon: "dc", title: "Data centres", text: "Big new consumers", tint: "var(--tech-wind-offshore)" },
  { href: "/explore", icon: "explore", title: "Explorer", text: "All 9.6 M units", tint: "var(--accent)" },
  { href: "/connect", icon: "ai", title: "Your AI", text: "Plug in via MCP", tint: "var(--lime)" },
];

const PICK = ["/wind#price", "/outlook#buildout", "/costs/wind#profit"];

export default async function Home() {
  const [data, allFindings] = await Promise.all([loadExplorerData(), loadFindings()]);
  const findings = PICK.map((h) => allFindings.find((f) => f.href === h)).filter((f) => f !== undefined);
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const year = data.ok ? data.manifest.as_of.slice(0, 4) : "";
  const kpis = data.ok ? data.kpis : [];
  const get = (t: string) => kpis.find((k) => k.technology === t);
  const gen = kpis.filter((k) => k.technology !== "storage");
  const total = gen.reduce((s, k) => s + k.installed_capacity_kw, 0);
  const ytd = gen.reduce((s, k) => s + k.added_capacity_kw_ytd, 0);

  return (
    <>
      <Header asOf={asOf} wide />
      <main className="w-full">
        {/* Hero: one line, the Ask box, a cartoon Germany */}
        <section className="brand-hero overflow-hidden text-brand-ink">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1fr_0.9fr] lg:items-center">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />
                Free · updated daily · AI-ready
              </p>
              <h1 className="mt-5 text-[2.6rem] leading-[1.02] sm:text-6xl">
                Germany&rsquo;s energy transition, <span className="text-lime">at a glance.</span>
              </h1>
              <p className="mt-4 max-w-md text-base text-brand-muted sm:text-lg">Every wind turbine, solar park and battery, on a map. Ask a question or pick a topic.</p>
              <div className="mt-6"><AskBox /></div>
            </div>
            <HeroScene className="mx-auto w-full max-w-[460px] lg:max-w-none" />
          </div>
        </section>

        {/* Topics as cartoon tiles */}
        <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
          <h2 className="text-3xl sm:text-4xl">What do you want to explore?</h2>
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {TILES.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="group flex h-full flex-col items-start rounded-[24px] border border-rule bg-surface p-5 transition-transform hover:-translate-y-1">
                  <span className="flex h-20 w-20 items-center justify-center rounded-[22px]" style={{ background: `color-mix(in srgb, ${t.tint} 22%, transparent)` }}>
                    <TileIcon name={t.icon} />
                  </span>
                  <span className="mt-4 text-lg font-extrabold tracking-[-0.02em]">{t.title}</span>
                  <span className="text-sm text-ink-muted">{t.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Three numbers */}
        <section className="border-y border-rule bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-10">
            <h2 className="text-2xl sm:text-3xl">Three numbers{asOf ? <span className="ml-2 text-sm font-semibold text-ink-muted">as of {asOf}</span> : null}</h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-3">
              {data.ok && (
                <li className="rounded-[20px] bg-paper p-5">
                  <p className="figures text-4xl font-extrabold tracking-[-0.03em]">{formatPower(total)}</p>
                  <p className="text-sm text-ink-muted">renewables running, <span className="font-semibold text-accent">+{formatPower(ytd)}</span> in {year}</p>
                  <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-rule" role="img" aria-label="Capacity mix by technology">
                    {MIX.map((m) => <span key={m.tech} style={{ width: `${((get(m.tech)?.installed_capacity_kw ?? 0) / total) * 100}%`, background: m.color }} />)}
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">{MIX.slice(0, 3).map((m) => `${m.label} ${formatPower(get(m.tech)?.installed_capacity_kw ?? 0)}`).join(" · ")}</p>
                </li>
              )}
              {findings.slice(0, data.ok ? 2 : 3).map((f) => (
                <li key={f.href}>
                  <Link href={f.href} className="group block h-full rounded-[20px] bg-paper p-5">
                    <p className="figures text-4xl font-extrabold tracking-[-0.03em]">{f.stat}</p>
                    <p className="text-sm text-ink-muted">{f.statLabel}</p>
                    <p className="mt-3 text-xs font-semibold text-accent">{f.area} <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span></p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Videos */}
        <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
          <h2 className="text-3xl sm:text-4xl">Watch</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <VideoCard id="intro" />
            <VideoCard id="wind" />
          </div>
        </section>

        {/* AI + trust, short */}
        <section className="mx-auto max-w-6xl px-5 pb-14">
          <div className="grid gap-3 sm:grid-cols-3">
            <Link href="/connect" className="rounded-[20px] bg-brand-deep p-5 text-brand-ink">
              <p className="font-bold">Connect your AI →</p>
              <p className="mt-1 text-sm text-brand-muted">Free MCP server, no login.</p>
            </Link>
            <Link href="/methodology" className="rounded-[20px] border border-rule p-5">
              <p className="font-bold">Sources and method →</p>
              <p className="mt-1 text-sm text-ink-muted">A source and date under every chart.</p>
            </Link>
            <Link href="/about" className="rounded-[20px] border border-rule p-5">
              <p className="font-bold">Who built this →</p>
              <p className="mt-1 text-sm text-ink-muted">A side project, built with Claude Code.</p>
            </Link>
          </div>
          <p className="mt-8 text-xs text-ink-muted">
            Built on open data from {SOURCES.join(", ")} and more. Source: Marktstammdatenregister{asOf ? `, as of ${asOf}` : ""}. Gross capacity; recent months are incomplete (late registrations).
          </p>
        </section>
      </main>
    </>
  );
}
