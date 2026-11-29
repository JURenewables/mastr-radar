import type { Metadata } from "next";

import { Header } from "@/components/layout/Header";
import { EnergyOutlook } from "@/components/outlook/EnergyOutlook";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Germany: energy outlook · Wattlas",
  description: "Is Germany on track for its 2030 renewable targets? Register trend against targets in law, grid-plan scenarios, IEA, Agora and 1.5 °C benchmarks, and electricity demand by sector: heat pumps, EVs, industry, hydrogen and data centres.",
};

const CHAPTERS = [
  ["buildout", "Build-out vs targets"],
  ["demand", "Demand"],
  ["drivers", "New loads"],
  ["electrification", "EVs and heat"],
  ["industry", "Industry"],
];

export default async function OutlookPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Germany · Energy outlook</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Where the energy transition is heading</h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-muted">
            Supply and demand to 2045: our register trend against the targets in law and the main
            scenarios, and how much electricity heat pumps, electric cars, industry, hydrogen and
            data centres will need.
          </p>
          <nav className="scroll-row mt-6 flex gap-2 overflow-x-auto text-sm" aria-label="Sections">
            {CHAPTERS.map(([id, t]) => (
              <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-full border border-rule px-3 py-1.5 font-semibold text-ink-muted hover:bg-surface hover:text-ink">
                {t}
              </a>
            ))}
          </nav>
        </section>
        {data.ok ? <EnergyOutlook version={data.manifest.as_of} /> : <p className="pb-10 text-ink-muted">{data.reason}</p>}
      </main>
    </>
  );
}
