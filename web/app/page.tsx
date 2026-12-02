import Link from "next/link";

import { AskBox } from "@/components/home/AskBox";
import { EuropePicker } from "@/components/home/EuropePicker";
import { TileIcon } from "@/components/home/Illustrations";
import { SourceFlow } from "@/components/home/SourceFlow";
import { CountrySwitch } from "@/components/layout/CountrySwitch";
import { Header } from "@/components/layout/Header";
import { VideoCard } from "@/components/ui/VideoCard";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { SERIES, editions } from "@/lib/reports";


const SOURCES = ["Marktstammdatenregister", "BNetzA auctions", "SMARD", "Deutscher Wetterdienst", "ENTSO-E", "Netztransparenz", "OpenStreetMap", "BKG"];


const TILES: { href: string; icon: string; title: string; text: string; tint: string }[] = [
  { href: "/monitor", icon: "map", title: "Build-out map", text: "37 years, one map", tint: "var(--accent)" },
  { href: "/wind", icon: "wind", title: "Wind", text: "Auctions, winners, turbines", tint: "var(--tech-wind-onshore)" },
  { href: "/solar", icon: "solar", title: "Solar", text: "Parks, rooftops, batteries", tint: "var(--tech-solar)" },
  { href: "/outlook", icon: "outlook", title: "Outlook", text: "Targets to 2045", tint: "var(--accent)" },
  { href: "/repowering", icon: "repower", title: "Repowering", text: "Old turbines, new ones", tint: "var(--tech-wind-onshore)" },
  { href: "/profitability", icon: "costs", title: "Profitability", text: "What projects cost and earn", tint: "var(--tech-solar)" },
  { href: "/players", icon: "players", title: "Players", text: "Who builds the most", tint: "var(--lime)" },
  { href: "/grid", icon: "grid", title: "Grid", text: "Bottlenecks and flows", tint: "var(--tech-hydro)" },
  { href: "/hubs", icon: "hubs", title: "Hubs", text: "Where it all meets", tint: "var(--tech-storage)" },
  { href: "/datacentres", icon: "dc", title: "Data centres", text: "Big new consumers", tint: "var(--tech-wind-offshore)" },
  { href: "/explore", icon: "explore", title: "Explorer", text: "All 9.6 M units", tint: "var(--accent)" },
  { href: "/connect", icon: "ai", title: "Your AI", text: "Plug in via MCP", tint: "var(--lime)" },
  { href: "/downloads", icon: "download", title: "Downloads", text: "Reports and CSV sheets", tint: "var(--tech-wind-onshore)" },
];

export default async function Home() {
  const data = await loadExplorerData();
  const eds = editions();
  const frozen = eds.filter((e) => e.frozen);
  const latest = frozen[0]?.id ?? "live";
  const latestLabel = frozen[0]?.label ?? "latest";
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;

  return (
    <>
      <Header asOf={asOf} wide />
      <main className="w-full">
        {/* Hero: one line, the Ask box, Europe with the covered countries */}
        <section className="brand-hero overflow-hidden text-brand-ink">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1fr_0.9fr] lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CountrySwitch current="de" />
                <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />
                  Free · updated daily · AI-ready
                </p>
              </div>
              <h1 className="mt-5 text-[2.6rem] leading-[1.02] sm:text-6xl">
                The energy transition, <span className="text-lime">at a glance.</span>
              </h1>
              <p className="mt-4 max-w-md text-base text-brand-muted sm:text-lg">Germany and France: every wind park, solar park and battery, on a map. Pick a country on the map, ask a question or pick a topic.</p>
              <div className="mt-6"><AskBox /></div>
            </div>
            <EuropePicker className="mx-auto w-full max-w-[460px] lg:max-w-none" />
          </div>
        </section>

        {/* Reports, prominent */}
        <section className="mx-auto max-w-6xl px-5 pt-12 sm:pt-16">
          <div className="rounded-[28px] border border-rule bg-surface p-5 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Reports</p>
                <h2 className="mt-2 text-3xl sm:text-4xl">Market intelligence, every quarter</h2>
                <p className="mt-2 max-w-2xl text-ink-muted">Germany: wind and solar auction reports with topic reports, grid and data centres, and transactions. France: market report and wind and solar tender reports. Each finding with a &quot;So what&quot;; print or save as PDF.</p>
              </div>
              <Link href="/reports" className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-paper">All reports →</Link>
            </div>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {SERIES.map((x, i) => (
                <li key={x.id}>
                  <Link href={`/reports/${x.country === "fr" ? "live" : latest}/${x.id}/full`} className={`flex h-full flex-col rounded-[18px] p-4 hover:outline hover:outline-2 hover:outline-accent ${i === 0 ? "brand-hero text-brand-ink" : "bg-paper"}`}>
                    <span className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${i === 0 ? "text-lime" : "text-accent"}`}>{x.country === "fr" ? "🇫🇷 " : "🇩🇪 "}{x.country === "fr" ? "Live" : latestLabel}{x.themes.length > 1 ? ` · ${x.themes.length - 1} topic reports` : ""}</span>
                    <span className="mt-1 font-extrabold leading-tight">{x.themes[0].title}</span>
                    <span className={`mt-1 text-[13px] ${i === 0 ? "text-brand-muted" : "text-ink-muted"}`}>{x.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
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

        {/* Videos */}
        <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
          <h2 className="text-3xl sm:text-4xl">Watch</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <VideoCard id="intro" />
            <VideoCard id="wind" />
          </div>
        </section>

        {/* Where the data comes from */}
        <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
          <h2 className="text-3xl sm:text-4xl">Where the data comes from</h2>
          <p className="mt-2 max-w-2xl text-ink-muted">Official registers and open data, collected and checked every night, then turned into what you see here.</p>
          <div className="mt-8"><SourceFlow /></div>
          <Link href="/sources" className="mt-5 inline-flex items-center gap-1 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper">All sources, links and how each is used <span aria-hidden>→</span></Link>
        </section>

        {/* AI + trust, short */}
        <section className="mx-auto max-w-6xl px-5 pb-14">
          <div className="grid gap-3 sm:grid-cols-3">
            <Link href="/connect" className="rounded-[20px] bg-brand-deep p-5 text-brand-ink">
              <p className="font-bold">Connect your AI →</p>
              <p className="mt-1 text-sm text-brand-muted">Free MCP server, no login.</p>
            </Link>
            <Link href="/methodology" className="rounded-[20px] border border-rule p-5">
              <p className="font-bold">Method and checks →</p>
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
