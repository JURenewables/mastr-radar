import type { Metadata } from "next";

import { Header } from "@/components/layout/Header";
import { TransactionsPage } from "@/components/players/TransactionsPage";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Transactions and strategies · Wattlas",
  description: "German wind, solar and battery deals since 2023 with seller, buyer and source; corporate moves; acquisition price ranges; which developers keep or sell; scaling; parks built from several auction bids.",
};

export default async function Page() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Germany · Transactions</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Who sells, who buys, and at what price</h1>
          <p className="mt-5 max-w-3xl text-lg text-ink-muted">Public deals, corporate moves and price ranges, plus what the register shows about which developers keep or sell their parks.</p>
        </section>
        <div className="flex flex-col">
          <TransactionsPage version={data.ok ? data.manifest.as_of : "0"} />
        </div>
      </main>
    </>
  );
}
