import type { Metadata } from "next";
import Link from "next/link";

import { IconBlob } from "@/components/home/Illustrations";
import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { SERIES, editions } from "@/lib/reports";

export const metadata: Metadata = {
  title: "Reports · Wattlas",
  description: "Quarterly reports: onshore wind and solar auctions (full report plus topic reports), grid and data centres, and transactions. Print or save as PDF.",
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
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Market intelligence, every quarter</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-muted">
            Four report series: onshore wind auctions and solar auctions (each a full report plus four shorter topic reports), grid and data centres, and transactions. Each finding comes with a &quot;So what&quot; for developers, IPPs and investors. A quarter&apos;s edition is frozen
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
            <div className="mt-6 grid gap-4">
              {SERIES.map((x) => (
                <div key={x.id} className="rounded-[22px] bg-paper p-4 sm:p-5">
                  <Link href={`/reports/${e.id}/${x.id}/full`} className="group flex gap-4">
                    <IconBlob name={x.icon} size="lg" />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-accent">{x.themes.length > 1 ? `Full report + ${x.themes.length - 1} topic reports` : "Report"}</span>
                      <span className="block text-xl font-extrabold tracking-[-0.02em] group-hover:underline">{x.themes[0].title}</span>
                      <span className="mt-1 block text-sm text-ink-muted">{x.themes[0].text}</span>
                    </span>
                  </Link>
                  {x.themes.length > 1 && (
                    <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                      {x.themes.slice(1).map((t) => (
                        <li key={t.id}>
                          <Link href={`/reports/${e.id}/${x.id}/${t.id}`} className="flex h-full gap-3 rounded-[16px] border border-rule p-3 hover:border-accent">
                            <IconBlob name={t.icon} size="sm" />
                            <span className="min-w-0">
                              <span className="block font-extrabold leading-tight">{t.title}</span>
                              <span className="mt-0.5 block text-[13px] text-ink-muted">{t.text}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      </main>
    </>
  );
}
