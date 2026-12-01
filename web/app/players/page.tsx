import type { Metadata } from "next";

import { Header } from "@/components/layout/Header";
import { Fold, MoreAnalyses } from "@/components/monitor/ui";
import { PipelineTracker } from "@/components/players/PipelineTracker";
import { Players } from "@/components/players/Players";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Players worldwide · Wattlas",
  description:
    "Competitor pipeline tracker (permitted, awarded, built, new permits) and the utilities, IPPs, investors and developers that compete in Germany's wind and solar auctions: staff, earnings, debt, capacity, markets abroad, generation mix and who is moving forward or stuck.",
};

export default async function PlayersPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Worldwide · Market participants</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Players worldwide</h1>
        </section>
        {data.ok ? <><PipelineTracker version={data.manifest.as_of} /><Fold mode="main" ids={["batteries", "size", "compare"]}><Players version={data.manifest.as_of} /></Fold><MoreAnalyses ids={["compare", "size", "batteries"]} titles={["18 players side by side", "Size vs German success", "Battery builders"]} why={{ compare: "Benchmark your company against 18 peers.", size: "Does size buy success in German auctions?", batteries: "Who is building batteries, and how much." }}><Fold mode="more" ids={["batteries", "size", "compare"]}><Players version={data.manifest.as_of} /></Fold></MoreAnalyses></> : <p className="pb-10 text-ink-muted">{data.reason}</p>}
      </main>
    </>
  );
}
