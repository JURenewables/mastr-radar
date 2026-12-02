import type { Metadata } from "next";

import { FranceEconomics } from "@/components/fr/FranceEconomics";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "Economics · France · Wattlas",
  description: "What French tender projects earn: project IRR by CRE round against a hurdle, break-even capex, sensitivities and every assumption.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr/economics" manifest={m} title="What French projects" accent="earn." text="What French tender projects earn: project IRR by CRE round against a hurdle, break-even capex, sensitivities and every assumption." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FranceEconomics version={m?.as_of ?? "0"} />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
