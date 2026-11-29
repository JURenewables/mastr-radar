import type { Metadata } from "next";

import { Header } from "@/components/layout/Header";
import { DataCentres } from "@/components/datacentres/DataCentres";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Data centres in Germany · Wattlas",
  description: "Where Germany's data centres are and are planned, how much power they need, which districts suit new ones (grid, fibre, water, waste heat), what they cost per MW, and which permits they need.",
};

const CHAPTERS = [
  ["where", "Where they are"],
  ["growth", "Growth"],
  ["siting", "Where new ones fit"],
  ["needs", "Needs and costs"],
  ["permits", "Permits"],
];

export default async function DataCentresPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Germany · Grid &amp; hubs · Data centres</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Data centres: where they go, what they need</h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-muted">
            The AI boom brings gigawatts of new demand to the grid. Where data centres are and are
            planned, how much power and water they need, which districts suit new ones, what they
            cost, and which permits they need.
          </p>
          <nav className="scroll-row mt-6 flex gap-2 overflow-x-auto text-sm" aria-label="Sections">
            {CHAPTERS.map(([id, t]) => (
              <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-full border border-rule px-3 py-1.5 font-semibold text-ink-muted hover:bg-surface hover:text-ink">
                {t}
              </a>
            ))}
          </nav>
        </section>
        {data.ok ? <DataCentres version={data.manifest.as_of} /> : <p className="pb-10 text-ink-muted">{data.reason}</p>}
      </main>
    </>
  );
}
