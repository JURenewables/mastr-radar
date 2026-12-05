import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Header } from "@/components/layout/Header";
import { Loading } from "@/components/monitor/ui";
import { FranceReport } from "@/components/reports/FranceReport";
import { FranceTenderReport } from "@/components/reports/FranceTenderReport";
import { GridReport } from "@/components/reports/GridReport";
import { SolarAuctionReport } from "@/components/reports/SolarAuctionReport";
import { TransactionsReport } from "@/components/reports/TransactionsReport";
import { ReportFlow } from "@/components/reports/kit";
import { WindAuctionReport } from "@/components/reports/WindAuctionReport";
import { loadExplorerData } from "@/lib/data";
import { loadFranceManifest } from "@/lib/fr-server";
import { formatDate } from "@/lib/format";
import { SERIES, editions, reportName, series as findSeries } from "@/lib/reports";

export function generateStaticParams() {
  return editions().flatMap((e) => SERIES.flatMap((s) => s.themes.map((t) => ({ edition: e.id, series: s.id, theme: t.id }))));
}

type P = { params: Promise<{ edition: string; series: string; theme: string }> };

function resolve(p: { edition: string; series: string; theme: string }) {
  const e = editions().find((x) => x.id === p.edition);
  const s = findSeries(p.series);
  const t = s?.themes.find((x) => x.id === p.theme);
  return { e, s, t };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { e, s, t } = resolve(await params);
  return e && s && t ? { title: `${reportName(s, t)} · ${e.label} · Wattlas`, description: t.text } : {};
}

export default async function EditionReportPage({ params }: P) {
  const { e, s, t } = resolve(await params);
  if (!e || !s || !t) notFound();
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const version = e.frozen ? (e.asOf ?? e.id) : data.ok ? data.manifest.as_of : "0";
  const edition = { label: e.label, frozen: e.frozen, asOf: e.asOf };
  const frAsOf = s.id.startsWith("france") ? (await loadFranceManifest())?.as_of : undefined;
  return (
    <>
      <div className="no-print"><Header asOf={asOf} wide /></div>
      <main className="mx-auto w-full max-w-5xl px-5 py-8 sm:py-12 xl:max-w-[1340px] print:p-0">
        <nav className="no-print mb-3 flex flex-wrap items-center gap-2 text-sm">
          <Link href={`/reports#${s.country}`} className="text-ink-muted hover:underline">← All reports</Link>
          <span className="text-ink-muted">·</span>
          <span aria-hidden>{s.country === "fr" ? "🇫🇷" : "🇩🇪"}</span>
          {SERIES.filter((x) => x.country === s.country).map((x) => (
            <Link key={x.id} href={`/reports/${e.id}/${x.id}/full`} className={`rounded-full px-3 py-1 ${x.id === s.id ? "bg-ink font-semibold text-paper" : "border border-rule"}`}>{x.title}</Link>
          ))}
        </nav>
        {s.themes.length > 1 && (
          <nav className="no-print mb-4 flex flex-wrap items-center gap-2 text-[13px]">
            {s.themes.map((x) => (
              <Link key={x.id} href={`/reports/${e.id}/${s.id}/${x.id}`} className={`rounded-full px-3 py-0.5 ${x.id === t.id ? "bg-accent font-semibold text-white" : "border border-rule"}`}>{x.id === "full" ? "Full report" : x.title}</Link>
            ))}
          </nav>
        )}
        <Suspense fallback={<Loading height={600} />}>
          {s.id === "wind" && <WindAuctionReport version={version} base={e.base} themeId={t.id} edition={edition} />}
          {s.id === "solar" && <SolarAuctionReport version={version} base={e.base} themeId={t.id} edition={edition} />}
          {s.id === "economics" && (
            <>
              <WindAuctionReport version={version} base={e.base} themeId="economics" edition={edition} />
              <div className="my-16 border-t border-rule" />
              <SolarAuctionReport version={version} base={e.base} themeId="economics" edition={edition} />
            </>
          )}
          {s.id === "grid" && <GridReport version={version} base={e.base} edition={edition} />}
          {s.id === "transactions" && <TransactionsReport version={version} base={e.base} edition={edition} />}
          {s.id === "france-wind" && <FranceTenderReport kind="wind" version={e.frozen ? version : (frAsOf ?? version)} base={e.base} edition={edition} />}
          {s.id === "france-solar" && <FranceTenderReport kind="solar" version={e.frozen ? version : (frAsOf ?? version)} base={e.base} edition={edition} />}
          {s.id === "france" && <FranceReport version={e.frozen ? version : (frAsOf ?? version)} base={e.base} edition={edition} />}
        </Suspense>
        <ReportFlow />
      </main>
    </>
  );
}
