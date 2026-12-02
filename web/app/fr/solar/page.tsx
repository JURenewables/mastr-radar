import type { Metadata } from "next";

import { FranceDashboard } from "@/components/fr/FranceDashboard";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "Solar · France · Wattlas",
  description: "Solar and batteries in France from the national register: build-out, departments, sizes, yields and capture prices.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr/solar" manifest={m} title="Solar in France," accent="site by site." text="Build-out by year and month, where the parks are, how big they are, what they yield and what solar earns on the market." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FranceDashboard version={m?.as_of ?? "0"} focus="solar" />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
