import type { Metadata } from "next";

import { Grid } from "@/components/grid/Grid";
import { Header } from "@/components/layout/Header";
import { Fold, MoreAnalyses } from "@/components/monitor/ui";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Germany: grid · Wattlas",
  description:
    "Germany's power grid and the energy transition: which grid operators connect wind, solar and storage, the four TSO control areas, large consumers and the demand wave, redispatch costs and the new connection rules.",
};

export default async function GridPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Germany · Grid</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Germany&rsquo;s grid</h1>
        </section>
        {data.ok ? <><Fold mode="main" ids={["voltage", "control-areas", "model"]}><Grid version={data.manifest.as_of} /></Fold><MoreAnalyses ids={["voltage", "control-areas", "model"]} titles={["Where they plug in", "Four control areas", "Towards a grid model"]} why={{ voltage: "At which voltage level projects connect: cost and queue.", "control-areas": "The four transmission areas and how they differ.", model: "What a public grid model could show next." }}><Fold mode="more" ids={["voltage", "control-areas", "model"]}><Grid version={data.manifest.as_of} /></Fold></MoreAnalyses></> : <p className="pb-10 text-ink-muted">{data.reason}</p>}
      </main>
    </>
  );
}
