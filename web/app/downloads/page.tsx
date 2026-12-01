import type { Metadata } from "next";
import Link from "next/link";

import { Datasheets } from "@/components/downloads/Datasheets";
import { IconBlob } from "@/components/home/Illustrations";
import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Downloads · Wattlas",
  description: "Reports and datasheets to download: the onshore wind auction report (PDF), award lists, round results, competitor pipeline, new permits and repowering targets as CSV. Free, updated daily.",
};

const REPORTS = [
  {
    href: "/reports",
    icon: "wind",
    title: "Onshore wind auction reports (quarterly)",
    text: "Quarterly editions: a full report plus four topic reports (market, economics, players, execution), each finding with a \"So what\": 2030 target gap and backlog, prices and competition, merit order, break-even award, win rates, wind yield and correction factor, project IRR, capex and market value, winners, concentration, momentum, player benchmark, speed to COD, build-out risk, permit timing, grid connection, hybrid sites, turbines and OEM strategy, pipeline outlook and implications for IPPs.",
    tag: "Updated with every round",
  },
];

export default async function DownloadsPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Downloads</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Reports and datasheets</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-muted">
            Ready for your own report or model. Every file carries its source, licence and as-of date{asOf ? ` (now ${asOf})` : ""}.
          </p>
        </section>

        <section className="tinted rounded-[28px] px-4 py-8 sm:px-10 sm:py-10" style={{ ["--tint" as string]: "var(--tech-wind-onshore)" }}>
          <div className="flex items-center gap-3"><IconBlob name="book" size="sm" /><h2 className="text-3xl">Reports</h2></div>
          <ul className="mt-6 grid gap-4">
            {REPORTS.map((r) => (
              <li key={r.href} className="flex flex-col gap-4 rounded-[20px] bg-paper p-5 sm:flex-row sm:items-center">
                <IconBlob name={r.icon} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-accent">{r.tag}</p>
                  <p className="text-xl font-extrabold tracking-[-0.02em]">{r.title}</p>
                  <p className="mt-1 text-sm text-ink-muted">{r.text}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link href={r.href} className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper">All reports</Link>
                  <Link href={r.href} className="rounded-full border border-rule px-4 py-2 text-sm font-semibold">PDF: open, then “Download PDF”</Link>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="my-8 tinted rounded-[28px] px-4 py-8 sm:px-10 sm:py-10" style={{ ["--tint" as string]: "var(--accent)" }}>
          <div className="flex items-center gap-3"><IconBlob name="download" size="sm" /><h2 className="text-3xl">Datasheets (CSV)</h2></div>
          <p className="mt-2 max-w-2xl text-ink-muted">Each link opens the table: filter, sort and pick columns, then download exactly that as CSV (opens in Excel or Google Sheets). Built from the same files the site uses.</p>
          <div className="mt-6"><Datasheets /></div>
        </section>

        <section className="mb-12 grid gap-3 sm:grid-cols-3">
          <Link href="/explore" className="rounded-[20px] border border-rule p-5"><p className="font-bold">Every unit, filtered →</p><p className="mt-1 text-sm text-ink-muted">Explorer: any filter, then CSV of units or districts.</p></Link>
          <Link href="/open-data" className="rounded-[20px] border border-rule p-5"><p className="font-bold">All files (JSON, Parquet) →</p><p className="mt-1 text-sm text-ink-muted">Stable links and a catalogue for developers and AI.</p></Link>
          <Link href="/sources" className="rounded-[20px] border border-rule p-5"><p className="font-bold">Sources and licences →</p><p className="mt-1 text-sm text-ink-muted">Where each number comes from.</p></Link>
        </section>
      </main>
    </>
  );
}
