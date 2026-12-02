import type { Metadata } from "next";

import { FranceDashboard } from "@/components/fr/FranceDashboard";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "Wind · France · Wattlas",
  description: "Onshore and offshore wind in France from the national register: build-out, departments, sizes, yields and capture prices.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr/wind" manifest={m} title="Wind in France," accent="park by park." text="Onshore and offshore build-out, where the parks are, how big they are, what they yield and what wind earns on the market." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FranceDashboard version={m?.as_of ?? "0"} focus="wind" />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
