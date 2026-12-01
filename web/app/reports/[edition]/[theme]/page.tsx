import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Header } from "@/components/layout/Header";
import { Loading } from "@/components/monitor/ui";
import { WindAuctionReport } from "@/components/reports/WindAuctionReport";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { THEMES, editions, theme } from "@/lib/reports";

export function generateStaticParams() {
  return editions().flatMap((e) => THEMES.map((t) => ({ edition: e.id, theme: t.id })));
}

export async function generateMetadata({ params }: { params: Promise<{ edition: string; theme: string }> }): Promise<Metadata> {
  const p = await params;
  const e = editions().find((x) => x.id === p.edition);
  const t = theme(p.theme);
  return e && t ? { title: `${t.title} · ${e.label} · Wattlas`, description: t.text } : {};
}

export default async function EditionReportPage({ params }: { params: Promise<{ edition: string; theme: string }> }) {
  const p = await params;
  const e = editions().find((x) => x.id === p.edition);
  const t = theme(p.theme);
  if (!e || !t) notFound();
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const version = e.frozen ? (e.asOf ?? e.id) : data.ok ? data.manifest.as_of : "0";
  return (
    <>
      <div className="no-print"><Header asOf={asOf} wide /></div>
      <main className="mx-auto w-full max-w-5xl px-5 py-8 sm:py-12 print:p-0">
        <nav className="no-print mb-4 flex flex-wrap items-center gap-2 text-sm">
          <Link href="/reports" className="text-ink-muted hover:underline">← All reports</Link>
          <span className="text-ink-muted">·</span>
          {THEMES.map((x) => (
            <Link key={x.id} href={`/reports/${e.id}/${x.id}`} className={`rounded-full px-3 py-1 ${x.id === t.id ? "bg-ink font-semibold text-paper" : "border border-rule"}`}>{x.id === "full" ? "Full report" : x.title}</Link>
          ))}
        </nav>
        <Suspense fallback={<Loading height={600} />}>
          <WindAuctionReport version={version} base={e.base} themeId={t.id} edition={{ label: e.label, frozen: e.frozen, asOf: e.asOf }} />
        </Suspense>
      </main>
    </>
  );
}
