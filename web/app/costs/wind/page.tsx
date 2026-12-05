import type { Metadata } from "next";

import { Costs } from "@/components/costs/Costs";
import { Header } from "@/components/layout/Header";
import { Fold, MoreAnalyses } from "@/components/monitor/ui";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Onshore wind costs · Wattlas",
  description: "What an onshore wind farm in Germany costs to build and run: investment and operating costs by component, four sources compared (Deutsche WindGuard, Fraunhofer ISE, Danish Energy Agency, IRENA), trends and award prices.",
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
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">What onshore wind costs</h1>
        </section>
        <Fold mode="main" ids={["trend", "compare", "method"]}>
        <Costs tech="wind_onshore" version={data.ok ? data.manifest.as_of : "0"} />
        </Fold>
        <MoreAnalyses ids={["trend", "compare", "method"]} titles={["Turbine price trend", "Sources compared", "Sources and method"]} why={{ trend: "Where turbine prices are heading: your CAPEX outlook.", compare: "How the cost studies differ, and why.", method: "Where each number comes from." }}>
          <Fold mode="more" ids={["trend", "compare", "method"]}>
        <Costs tech="wind_onshore" version={data.ok ? data.manifest.as_of : "0"} />
          </Fold>
        </MoreAnalyses>
      </main>
    </>
  );
}
