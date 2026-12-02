import type { Metadata } from "next";

import { FrancePlayers } from "@/components/fr/FrancePlayers";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "Players and deals · France · Wattlas",
  description: "French wind operators by group (permit register and company directory), who converts bids into CRE awards, tender winners by group, and public transactions.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr/players" manifest={m} title="Who builds France," accent="and who buys." text="French wind operators by group (permit register and company directory), who converts bids into CRE awards, tender winners by group, and public transactions." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FrancePlayers version={m?.as_of ?? "0"} />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
