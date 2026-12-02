import type { Metadata } from "next";

import { FranceGrid } from "@/components/fr/FranceGrid";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "Grid · France · Wattlas",
  description: "French grid: transmission constraints expected in 3–5 years, energy that cannot be evacuated by region, renewable projects in development and capacity by substation.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr/grid" manifest={m} title="Where the French grid" accent="gets tight." text="French grid: transmission constraints expected in 3–5 years, energy that cannot be evacuated by region, renewable projects in development and capacity by substation." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FranceGrid version={m?.as_of ?? "0"} />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
