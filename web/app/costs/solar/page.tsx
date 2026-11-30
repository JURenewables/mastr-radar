import type { Metadata } from "next";
import Link from "next/link";

import { Costs } from "@/components/costs/Costs";
import { Profit } from "@/components/costs/Profit";
import { Header } from "@/components/layout/Header";
import { Fold, MoreAnalyses } from "@/components/monitor/ui";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Solar PV costs and profitability · Wattlas",
  description: "What a solar park or rooftop system costs to build and run: investment by component, segments, sources compared (Danish Energy Agency, Fraunhofer ISE, IRENA), trends and award prices.",
};

export default async function CostsPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Germany · Costs</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">What solar PV costs and earns</h1>
          <nav className="mt-6 flex gap-2 text-sm font-semibold">
            <Link href="/costs/wind" className="rounded-full border border-rule px-4 py-1.5 hover:text-ink">Onshore wind</Link>
            <Link href="/costs/solar" className="rounded-full border border-rule px-4 py-1.5 hover:text-ink">Solar PV</Link>
          </nav>
        </section>
        <Fold mode="main" ids={["trend", "compare", "method"]}>
        <Costs tech="solar" version={data.ok ? data.manifest.as_of : "0"} extra={<Profit tech="solar" version={data.ok ? data.manifest.as_of : "0"} />} />
        </Fold>
        <MoreAnalyses ids={["trend", "compare", "method"]} titles={["Cost trend since 2010", "Sources compared", "Sources and method"]} why={{ trend: "How far costs fell, and the trend ahead.", compare: "How the cost studies differ, and why.", method: "Where each number comes from." }}>
          <Fold mode="more" ids={["trend", "compare", "method"]}>
        <Costs tech="solar" version={data.ok ? data.manifest.as_of : "0"} extra={<Profit tech="solar" version={data.ok ? data.manifest.as_of : "0"} />} />
          </Fold>
        </MoreAnalyses>
      </main>
    </>
  );
}
