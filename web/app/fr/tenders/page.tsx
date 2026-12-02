import type { Metadata } from "next";

import { FranceTenders } from "@/components/fr/FranceTenders";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "CRE tenders · France · Wattlas",
  description: "French PPE2 tenders for onshore wind, ground-mounted and rooftop solar and technology-neutral rounds: bids and awards, prices, land type, project size, community commitments, parent companies, winner lists and what is built.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr/tenders" manifest={m} title="French tenders," accent="round by round." text="Every PPE2 round of the energy regulator CRE since 2021: what was called, bid and awarded, at what price, on what land, by whom, and what got built." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FranceTenders version={m?.as_of ?? "0"} />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
