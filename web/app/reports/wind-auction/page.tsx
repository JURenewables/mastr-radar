import type { Metadata } from "next";
import { Suspense } from "react";

import { Header } from "@/components/layout/Header";
import { Loading } from "@/components/monitor/ui";
import { WindAuctionReport } from "@/components/reports/WindAuctionReport";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Onshore wind auction report · Wattlas",
  description:
    "The latest German onshore wind auction in detail (winners, prices, merit order by site, correction factor, turbines) and in the context of every round since 2019. Print or save as PDF.",
};

export default async function WindAuctionReportPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <div className="no-print"><Header asOf={asOf} wide /></div>
      <main className="mx-auto w-full max-w-5xl px-5 py-8 sm:py-12 print:p-0">
        {data.ok ? (
          <Suspense fallback={<Loading height={600} />}>
            <WindAuctionReport version={data.manifest.as_of} edition={{ label: "Q1 2027 (in progress)", frozen: false }} />
          </Suspense>
        ) : (
          <p className="text-ink-muted">{data.reason}</p>
        )}
      </main>
    </>
  );
}
