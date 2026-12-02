import type { Metadata } from "next";

import { FrancePipeline } from "@/components/fr/FrancePipeline";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "Pipeline and repowering · France · Wattlas",
  description: "Wind farms permitted or under construction (permit register), CRE awards not yet built, and old wind parks due for repowering.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr/pipeline" manifest={m} title="What comes next" accent="in France." text="Wind farms permitted or under construction (permit register), CRE awards not yet built, and old wind parks due for repowering." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FrancePipeline version={m?.as_of ?? "0"} />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
