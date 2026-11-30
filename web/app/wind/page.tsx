import type { Metadata } from "next";

import { Header } from "@/components/layout/Header";
import { VideoCard } from "@/components/ui/VideoCard";
import { Colocation } from "@/components/monitor/Colocation";
import { Monitor } from "@/components/monitor/Monitor";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Germany: wind & auctions · Wattlas",
  description:
    "Germany's onshore wind industry: turbine makers and models, repowering, and every onshore wind auction since 2019 with prices, winners, a map of awarded projects and estimated site quality.",
};

export default async function WindPage() {
  const data = await loadExplorerData();
  if (!data.ok) {
    return (
      <>
        <Header />
        <main className="mx-auto w-full max-w-3xl px-5 py-12">
          <h1 className="text-3xl">Data temporarily unavailable</h1>
          <p className="mt-4 text-ink-muted">{data.reason}</p>
        </main>
      </>
    );
  }
  const asOf = formatDate(data.manifest.as_of);
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Germany · Onshore wind</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Germany&rsquo;s wind &amp; auctions</h1>
          <div id="deep-dive" className="mt-8 max-w-3xl scroll-mt-24"><VideoCard id="wind" /></div>
        </section>
        <Monitor asOf={data.manifest.as_of} part="wind" />
        <Colocation version={data.manifest.as_of} />
        <p className="pb-10 text-xs text-ink-muted">
          Sources: Marktstammdatenregister (as of {asOf}), Bundesnetzagentur award lists and round
          results, Deutscher Wetterdienst wind grid. See the methodology page for definitions and
          limits.
        </p>
      </main>
    </>
  );
}
