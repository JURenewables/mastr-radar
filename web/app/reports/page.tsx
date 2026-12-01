import type { Metadata } from "next";
import Link from "next/link";

import { IconBlob } from "@/components/home/Illustrations";
import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { THEMES, editions } from "@/lib/reports";

export const metadata: Metadata = {
  title: "Reports · Wattlas",
  description: "Quarterly onshore wind auction intelligence reports: market and prices, project economics, players and deals, execution and outlook, and the full report. Print or save as PDF.",
};

export default async function ReportsPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const eds = editions().slice().sort((a, b) => Number(b.frozen) - Number(a.frozen));
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Reports</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Auction intelligence, every quarter</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-muted">
            One full report and four shorter ones by topic, each finding with a &quot;So what&quot; for developers and IPPs. A quarter&apos;s edition is frozen
            with its data, so it stays citable; the next edition is built on the daily data until it is frozen in turn.
          </p>
        </section>
        {eds.map((e) => (
          <section key={e.id} className="tinted mb-8 rounded-[28px] px-4 py-8 sm:px-10 sm:py-10" style={{ ["--tint" as string]: e.frozen ? "var(--tech-wind-onshore)" : "var(--accent)" }}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-3xl">{e.label}</h2>
              <span className="rounded-full bg-paper px-3 py-1 text-xs font-semibold text-ink-muted">{e.frozen ? `Frozen${e.asOf ? `, data as of ${formatDate(e.asOf)}` : ""}` : "In progress, updated daily"}</span>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-ink-muted">{e.note}</p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {THEMES.map((t) => (
                <li key={t.id} className={t.id === "full" ? "sm:col-span-2" : ""}>
                  <Link href={`/reports/${e.id}/${t.id}`} className="flex h-full gap-4 rounded-[20px] bg-paper p-5 hover:outline hover:outline-2 hover:outline-accent">
                    <IconBlob name={t.icon} size={t.id === "full" ? "lg" : "sm"} />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-accent">{t.id === "full" ? "Full report" : "Topic report"}</span>
                      <span className="block text-lg font-extrabold tracking-[-0.02em]">{t.title}</span>
                      <span className="mt-1 block text-sm text-ink-muted">{t.text}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
