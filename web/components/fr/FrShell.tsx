import Link from "next/link";

import { CountrySwitch } from "@/components/layout/CountrySwitch";
import type { FrManifest } from "@/lib/fr-server";

// France pages share this hero, sub-navigation and the sources-and-gaps block.
export const FR_SOURCES: { name: string; what: string; licence: string; rhythm: string; href: string }[] = [
  {
    name: "Registre national des installations de production et de stockage d'électricité",
    what: "Every grid-connected production and storage site in France (RTE, Enedis, EDF SEI and local grid operators): technology, capacity, commune, connection and commissioning dates. Sites under 36 kW only as totals per area.",
    licence: "Licence Ouverte 2.0",
    rhythm: "Twice a year (30 June, 31 December)",
    href: "https://www.data.gouv.fr/datasets/5bfcc5a006e3e744e304ccf0",
  },
  {
    name: "CRE tenders (PPE2 onshore wind, ground-mounted PV, technology-neutral)",
    what: "Used now: round totals per PPE2 period, hand-checked from CRE synthesis reports. Results per tender period: volume called, bids, winners, average prices; 20-year contracts for difference (complément de rémunération).",
    licence: "Public documents",
    rhythm: "Per tender period",
    href: "https://www.cre.fr/",
  },
  {
    name: "Géorisques: installations classées (ICPE), wind farms",
    what: "Used now: every operating wind farm with its project company, status and location; owners traced through the Annuaire des entreprises (legal-entity directors).",
    licence: "Licence Ouverte 2.0",
    rhythm: "Weekly",
    href: "https://www.georisques.gouv.fr/",
  },
  {
    name: "RTE via ODRÉ: grid constraints and projects in development",
    what: "Used now: residual transmission constraints in 3–5 years, energy not evacuated by region, renewable projects in development by region.",
    licence: "Licence Ouverte 2.0",
    rhythm: "Yearly",
    href: "https://odre.opendatasoft.com/",
  },
  {
    name: "Energy-Charts (Fraunhofer ISE), France bidding zone",
    what: "Used now: day-ahead prices, generation by technology (for capture prices) and installed capacity per year.",
    licence: "CC BY 4.0",
    rhythm: "Nightly",
    href: "https://www.energy-charts.info",
  },
  {
    name: "ENTSO-E Transparency Platform (France bidding zone)",
    what: "Not yet used directly (Energy-Charts covers prices and generation).",
    licence: "ENTSO-E terms of use",
    rhythm: "Daily",
    href: "https://transparency.entsoe.eu/",
  },
  {
    name: "ERA5 reanalysis (Copernicus)",
    what: "Not yet used: the register's fed-in energy gives real capacity factors instead.",
    licence: "Copernicus licence",
    rhythm: "Monthly",
    href: "https://cds.climate.copernicus.eu/",
  },
];

export const FR_GAPS = [
  "One row per site (a wind park, not a turbine): no turbine maker, model, hub height or rotor.",
  "No coordinates: location by commune, IRIS and grid substation (poste source), so maps work at commune and department level.",
  "Site names are often withheld (\"Confidentiel\") and no operator is given: wind operators come from the permit register (ICPE) and the company directory, solar winners from CRE lists.",
  "Snapshots twice a year instead of a daily export; sites under 36 kW only as totals per area.",
  "A plus over Germany: rolling annual energy fed into the grid for most sites, so real capacity factors per region become possible.",
];

const NAV = [
  { href: "/fr", label: "Overview" },
  { href: "/fr/solar", label: "Solar" },
  { href: "/fr/wind", label: "Wind" },
  { href: "/fr/tenders", label: "Tenders" },
  { href: "/fr/players", label: "Players & deals" },
  { href: "/fr/economics", label: "Economics" },
  { href: "/fr/pipeline", label: "Pipeline" },
  { href: "/fr/grid", label: "Grid" },
  { href: "/reports/live/france/full", label: "France report" },
];

export function FrHero({ title, accent, text, active, manifest }: { title: string; accent: string; text: string; active: string; manifest: FrManifest | null }) {
  const asOf = manifest ? new Date(`${manifest.as_of}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <section className="brand-hero overflow-hidden text-brand-ink">
      <div className="mx-auto max-w-6xl px-5 pb-8 pt-8 sm:pt-12">
        <div className="flex flex-wrap items-center gap-2">
          <CountrySwitch current="fr" />
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-lime" aria-hidden />
            {asOf ? `National register, snapshot of ${asOf}` : "First French data run pending"}
          </p>
        </div>
        <h1 className="mt-5 max-w-3xl text-[2.4rem] leading-[1.02] sm:text-6xl">
          {title} <span className="text-lime">{accent}</span>
        </h1>
        <p className="mt-4 max-w-xl text-base text-brand-muted sm:text-lg">{text}</p>
        <nav aria-label="France pages" className="scroll-row mt-6 flex gap-2 overflow-x-auto">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.href === active ? "page" : undefined} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${n.href === active ? "bg-lime text-brand-deep" : "bg-white/10 hover:bg-white/15"}`}>{n.label}</Link>
          ))}
        </nav>
      </div>
    </section>
  );
}

export function FrSourcesGaps() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-16">
      <h2 className="text-3xl sm:text-4xl">Sources</h2>
      <ul className="mt-6 grid gap-3 md:grid-cols-2">
        {FR_SOURCES.map((s) => (
          <li key={s.name} className="rounded-[20px] border border-rule p-4">
            <a href={s.href} target="_blank" rel="noreferrer" className="font-bold text-accent underline-offset-2 hover:underline">{s.name} ↗</a>
            <p className="mt-1 text-sm text-ink-muted">{s.what}</p>
            <p className="mt-2 text-xs text-ink-muted">{s.licence} · {s.rhythm}</p>
          </li>
        ))}
      </ul>
      <div className="mt-6 rounded-[24px] bg-surface p-5 sm:p-6">
        <h2 className="text-2xl">Gaps compared with Germany</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-muted">
          {FR_GAPS.map((g) => <li key={g}>{g}</li>)}
          <li>CRE publishes no names of losing bids since 2023 and no individual prices: win rates use CRE's parent-company shares of bids and awards. Permits in procedure and substation hosting capacity are not open data.</li>
        </ul>
        <p className="mt-3 text-xs text-ink-muted">Register data: RTE, Enedis, EDF SEI and local grid operators via ODRÉ, Licence Ouverte 2.0; processed by Wattlas. Boundaries © IGN Admin Express, Licence Ouverte 2.0.</p>
        <Link href="/" className="mt-5 inline-flex rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper">← Germany</Link>
      </div>
    </section>
  );
}
