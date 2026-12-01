import type { Metadata } from "next";
import Link from "next/link";

import { ProfitabilityTabs } from "@/components/costs/ProfitabilityTabs";
import { ProfitCompare } from "@/components/costs/ProfitCompare";
import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Profitability of wind and solar projects · Wattlas",
  description: "What awarded onshore wind and solar projects in Germany earn: project and equity IRR per auction round, EEG then merchant, hurdle rates with a benchmark, the market price winners need, sensitivities.",
};

export default async function ProfitabilityPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const v = data.ok ? data.manifest.as_of : "0";
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Germany · Profitability</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">What awarded wind and solar projects earn</h1>
          <p className="mt-5 max-w-3xl text-lg text-ink-muted">
            Every auction award since 2019 through one cash-flow model: investment, yield, the award as a floor with the market
            upside kept, merchant sales after the EEG years, and hurdle rates by risk. Costs by component are on the{" "}
            <Link href="/costs/wind" className="underline">wind</Link> and <Link href="/costs/solar" className="underline">solar</Link> cost pages.
          </p>
        </section>
        <section className="rounded-[20px] border border-rule bg-surface p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Wind and solar compared</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.02em]">Returns against hurdles, side by side</h2>
          <div className="mt-4">
            <ProfitCompare version={v} />
          </div>
          <p className="mt-3 text-[12px] text-ink-muted">Source: own model on Bundesnetzagentur auction results and Marktstammdatenregister; costs, financing, market prices and hurdles as listed below. Pre-tax unless noted. Data processed by Wattlas.</p>
        </section>
        <div className="mt-10">
          <ProfitabilityTabs version={v} />
        </div>
      </main>
    </>
  );
}
