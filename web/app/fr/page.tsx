import type { Metadata } from "next";

import { FranceDashboard } from "@/components/fr/FranceDashboard";
import { FrHero, FrSourcesGaps } from "@/components/fr/FrShell";
import { Header } from "@/components/layout/Header";
import { loadFranceManifest } from "@/lib/fr-server";

export const metadata: Metadata = {
  title: "France · Wattlas",
  description: "France's energy transition: solar, wind and batteries from the national register, by year, department and region; capture prices.",
};

export default async function Page() {
  const m = await loadFranceManifest();
  return (
    <>
      <Header wide />
      <main className="w-full">
        <FrHero active="/fr" manifest={m} title={"France\u2019s energy transition,"} accent="at a glance." text="Every grid-connected solar, wind and battery site in the national register: how much, where, how fast, and what it earns." />
        <div className="mx-auto max-w-6xl px-5 py-8">
          <FranceDashboard version={m?.as_of ?? "0"} focus="all" />
        </div>
        <FrSourcesGaps />
      </main>
    </>
  );
}
