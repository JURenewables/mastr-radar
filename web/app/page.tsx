import Link from "next/link";

import { AskBox } from "@/components/home/AskBox";
import { EuropePicker } from "@/components/home/EuropePicker";
import { SourcesFlow } from "@/components/home/SourcesFlow";
import { TileIcon } from "@/components/home/Illustrations";
import { CountrySwitch } from "@/components/layout/CountrySwitch";
import { Header } from "@/components/layout/Header";
import { VideoCard } from "@/components/ui/VideoCard";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { SERIES, editions } from "@/lib/reports";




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
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;

  return (
    <>
      <Header asOf={asOf} wide />
      <main className="w-full">
        {/* Hero: one line, the Ask box, Europe with the covered countries */}
        <section className="brand-hero overflow-hidden text-brand-ink">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 pb-10 pt-8 sm:pt-12 lg:grid-cols-[1fr_0.9fr] lg:items-center">
            <div>
              <CountrySwitch current="de" />
              <h1 className="mt-5 text-[2.6rem] leading-[1.02] sm:text-6xl">
                The energy transition, <span className="text-lime">at a glance.</span>
              </h1>
              <p className="mt-4 max-w-md text-base text-brand-muted sm:text-lg">Every wind park, solar park and battery in Germany and France.</p>
              <div className="mt-6"><AskBox examples={false} /></div>
            </div>
            <EuropePicker className="mx-auto w-full max-w-[460px] lg:max-w-none" />
          </div>
        </section>

        {/* Reports: links only */}
        <section className="mx-auto max-w-6xl px-5 pt-12 sm:pt-16">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-3xl sm:text-4xl">Reports</h2>
            <Link href="/reports" className="text-sm font-semibold text-accent">All reports →</Link>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {(["de", "fr"] as const).map((c) => (
              <div key={c} className="rounded-[20px] border border-rule p-4">
                <p className="text-sm font-semibold text-ink-muted"><span aria-hidden>{c === "fr" ? "🇫🇷" : "🇩🇪"}</span> {c === "fr" ? "France" : "Germany"}</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {SERIES.filter((x) => x.country === c).map((x) => (
                    <li key={x.id}>
                      <Link href={`/reports/${c === "fr" ? "live" : latest}/${x.id}/full`} className="inline-block rounded-full bg-surface px-3.5 py-1.5 text-sm font-semibold hover:bg-rule">{x.title} →</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Topics */}
        <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
          <h2 className="text-3xl sm:text-4xl">Explore</h2>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {TILES.map((t) => (
              <li key={t.href}>
                <Link href={t.href} className="group flex h-full items-center gap-3 rounded-[20px] border border-rule p-3 transition-colors hover:bg-surface">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-surface [&_svg]:h-9 [&_svg]:w-9">
                    <TileIcon name={t.icon} />
                  </span>
                  <span className="font-bold tracking-[-0.01em]">{t.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Videos */}
        <section className="mx-auto max-w-6xl px-5 pb-12 sm:pb-16">
          <h2 className="text-3xl sm:text-4xl">Watch</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <VideoCard id="intro" brief />
            <VideoCard id="wind" brief />
          </div>
        </section>

        {/* Trust: the sources graphic, then links */}
        <section className="mx-auto max-w-6xl px-5 pb-14">
          <SourcesFlow />
          <div className="mt-6 flex flex-wrap gap-2">
            {[["/methodology", "Method and checks"], ["/connect", "Connect your AI"], ["/about", "Who built this"]].map(([href, label]) => (
              <Link key={href} href={href} className="rounded-full border border-rule px-4 py-2 text-sm font-semibold hover:bg-surface">{label} →</Link>
            ))}
          </div>
          <p className="mt-6 text-xs text-ink-muted">Source: Marktstammdatenregister and other open data{asOf ? `, as of ${asOf}` : ""}. Recent months are incomplete (late registrations).</p>
        </section>
      </main>
    </>
  );
}
