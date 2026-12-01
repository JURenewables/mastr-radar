import type { Metadata } from "next";
import Link from "next/link";

import { CountrySwitch } from "@/components/layout/CountrySwitch";
import { Header } from "@/components/layout/Header";

// France (kick-off, 2 Dec 2026). No French data is shown yet: this page states
// the plan, the sources and the status. Figures appear only once the French
// pipeline runs and its contract is approved (docs/contracts.md, France draft).
export const metadata: Metadata = {
  title: "France · Wattlas",
  description: "Wattlas for France: the national register of production and storage sites, CRE tenders and market prices. In preparation.",
};

const SOURCES: { name: string; what: string; licence: string; rhythm: string; href: string }[] = [
  {
    name: "Registre national des installations de production et de stockage d'électricité",
    what: "Every grid-connected production and storage site in France (RTE, Enedis, EDF SEI and local grid operators): technology, capacity, commune, connection and commissioning dates. Sites under 36 kW only as totals per area.",
    licence: "Licence Ouverte 2.0",
    rhythm: "Twice a year (30 June, 31 December)",
    href: "https://www.data.gouv.fr/datasets/5bfcc5a006e3e744e304ccf0",
  },
  {
    name: "CRE tenders (PPE2 onshore wind, ground-mounted PV, technology-neutral)",
    what: "Results per tender period: volume called, bids, winners, average prices; 20-year contracts for difference (complément de rémunération).",
    licence: "Public documents",
    rhythm: "Per tender period",
    href: "https://www.cre.fr/",
  },
  {
    name: "ENTSO-E Transparency Platform (France bidding zone)",
    what: "Day-ahead prices and generation by technology, for capture prices of wind and solar.",
    licence: "ENTSO-E terms of use",
    rhythm: "Daily",
    href: "https://transparency.entsoe.eu/",
  },
  {
    name: "ERA5 reanalysis (Copernicus)",
    what: "Wind and solar radiation for yield estimates, replacing the German DWD grids.",
    licence: "Copernicus licence",
    rhythm: "Monthly",
    href: "https://cds.climate.copernicus.eu/",
  },
];

const PLAN: { t: string; d: string; status: "now" | "next" | "later" }[] = [
  { t: "Data check", d: "Done: the register downloads in our pipeline (about 144,000 rows, 51 columns); columns and totals are mapped.", status: "now" },
  { t: "Contract", d: "Fix the French files and columns before any code reaches the site (approval needed).", status: "now" },
  { t: "Monitor and map", d: "Capacity by technology, region and department, build-out over time.", status: "next" },
  { t: "Wind and solar", d: "Parks by size, commissioning year and region; repowering candidates.", status: "next" },
  { t: "Tenders", d: "CRE results per period: volumes, oversubscription, prices; winners where published.", status: "later" },
  { t: "Reports", d: "French wind and solar tender reports in the same format as the German ones.", status: "later" },
];

const KNOWN_GAPS = [
  "One row per site (a wind park, not a turbine): no turbine maker, model, hub height or rotor.",
  "No coordinates: location by commune, IRIS and grid substation (poste source), so maps work at commune and department level.",
  "Site names are often withheld (\"Confidentiel\") and no operator is given: owner analyses will lean on tender winner lists and company sources.",
  "Snapshots twice a year instead of a daily export; sites under 36 kW only as totals per area.",
  "A plus over Germany: rolling annual energy fed into the grid for most sites, so real capacity factors per region become possible.",
];

export default function FrancePage() {
  return (
    <>
      <Header wide />
      <main className="w-full">
        <section className="brand-hero overflow-hidden text-brand-ink">
          <div className="mx-auto max-w-6xl px-5 pb-10 pt-8 sm:pt-12">
            <div className="flex flex-wrap items-center gap-2">
              <CountrySwitch current="fr" />
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-[#f59e0b]" aria-hidden />
                In preparation · no French figures yet
              </p>
            </div>
            <h1 className="mt-5 max-w-3xl text-[2.6rem] leading-[1.02] sm:text-6xl">
              France&rsquo;s energy transition, <span className="text-lime">coming next.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base text-brand-muted sm:text-lg">
              The same atlas for France: every grid-connected wind, solar and storage site from the national register, the CRE tenders and market prices.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12">
          <h2 className="text-3xl sm:text-4xl">The plan</h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PLAN.map((p, i) => (
              <li key={p.t} className="rounded-[20px] border border-rule bg-surface p-4">
                <p className="flex items-center gap-2 text-sm font-extrabold">
                  <span className="figures flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[12px] text-lime">{i + 1}</span>
                  {p.t}
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.status === "now" ? "bg-accent text-paper" : "bg-paper text-ink-muted"}`}>{p.status}</span>
                </p>
                <p className="mt-2 text-sm text-ink-muted">{p.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-12">
          <h2 className="text-3xl sm:text-4xl">Sources</h2>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {SOURCES.map((s) => (
              <li key={s.name} className="rounded-[20px] border border-rule p-4">
                <a href={s.href} target="_blank" rel="noreferrer" className="font-bold text-accent underline-offset-2 hover:underline">{s.name} ↗</a>
                <p className="mt-1 text-sm text-ink-muted">{s.what}</p>
                <p className="mt-2 text-xs text-ink-muted">{s.licence} · {s.rhythm}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16">
          <div className="rounded-[24px] bg-surface p-5 sm:p-6">
            <h2 className="text-2xl">Gaps compared with Germany</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-muted">
              {KNOWN_GAPS.map((g) => <li key={g}>{g}</li>)}
            </ul>
            <Link href="/" className="mt-5 inline-flex rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper">← Back to Germany</Link>
          </div>
        </section>
      </main>
    </>
  );
}
