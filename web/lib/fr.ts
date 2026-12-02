"use client";

// France (contract v1.23, "fr-0.1"): types and loaders for web/public/data/fr/.
import { useEffect, useState } from "react";

import { cssVar } from "./theme";

export type FrTech = "solar" | "wind_onshore" | "wind_offshore" | "storage" | "hydro" | "biomass" | "nuclear" | "fossil" | "other";
export type FrFocus = "all" | "solar" | "wind";

export interface FrOverview {
  as_of: string;
  totals: { technology: FrTech; mw: number; sites: number; small_sites: number; small_mw: number }[];
  by_year: { year: number; technology: FrTech; mw: number; sites: number }[];
  by_month: { month: string; technology: FrTech; mw: number; sites: number }[];
  departments: { code: string; name: string; region: string; area_km2: number | null; mw: Partial<Record<FrTech, number>>; added_3y_mw: Partial<Record<FrTech, number>> }[];
  regions: { region: string; mw: Partial<Record<FrTech, number>> }[];
  size_bands: { technology: FrTech; band: string; mw: number; sites: number }[];
  voltage: { technology: FrTech; voltage: string; mw: number; sites: number }[];
  capacity_factors: { technology: FrTech; region: string | null; cf: number; sites: number }[];
  targets: { source?: string; url?: string } & Partial<Record<FrTech, Record<string, number | [number, number]>>>;
  tenders?: FrTenders | null;
  market: null | {
    monthly: { month: string; base: number | null; solar: number | null; wind: number | null; negative_hours: number }[];
    installed_gw?: { years: string[]; series: { name: string; data: (number | null)[] }[] };
  };
}
export type FrTenderFamily = "wind" | "solar_ground" | "solar_roof" | "neutral";
export interface FrTenderPeriod {
  family: FrTenderFamily;
  period: number;
  bid_deadline: string;
  result_date: string;
  volume_mw: number;
  bids: number | null;
  bids_mw: number | null;
  bids_price: number | null;
  awards: number;
  awarded_mw: number;
  award_price: number;
  note: string | null;
  source: string;
}
export interface FrTenders { families: Record<FrTenderFamily, { label: string; tender: string }>; periods: FrTenderPeriod[] }
export const TENDER_LABEL: Record<FrTenderFamily, string> = { wind: "Onshore wind", solar_ground: "Ground-mounted solar", solar_roof: "Rooftop solar", neutral: "Technology-neutral" };
export const TENDER_COLOR = (f: FrTenderFamily) => (f === "wind" ? cssVar("--tech-wind-onshore") : f === "solar_ground" ? cssVar("--tech-solar") : f === "solar_roof" ? "#b45309" : "#0f766e");
export const FOCUS_TENDERS: Record<FrFocus, FrTenderFamily[]> = { all: ["wind", "solar_ground", "solar_roof", "neutral"], solar: ["solar_ground", "solar_roof", "neutral"], wind: ["wind", "neutral"] };
export const FR_TENDER_SOURCE = "Source: CRE, synthesis reports per tender period (PPE2), compiled and hand-checked by Wattlas.";

export interface FrSite { id: string; technology: FrTech; mw: number; commissioned: string; municipality: string | null; department: string | null; department_code: string | null; region: string | null; substation: string | null; voltage: string | null }
export interface FrSites { as_of: string; min_mw: number; sites: FrSite[] }
export interface FrData { overview: FrOverview; sites: FrSites; geo: GeoJSON.FeatureCollection }

export const FR_LABEL: Record<FrTech, string> = {
  solar: "Solar",
  wind_onshore: "Onshore wind",
  wind_offshore: "Offshore wind",
  storage: "Batteries",
  hydro: "Hydro",
  biomass: "Bioenergy",
  nuclear: "Nuclear",
  fossil: "Fossil",
  other: "Other",
};
const VAR: Partial<Record<FrTech, string>> = {
  solar: "--tech-solar",
  wind_onshore: "--tech-wind-onshore",
  wind_offshore: "--tech-wind-offshore",
  storage: "--tech-storage",
  hydro: "--tech-hydro",
  biomass: "--tech-biomass",
};
export const frColor = (t: FrTech) => (VAR[t] ? cssVar(VAR[t]!) : t === "nuclear" ? "#e11d48" : t === "fossil" ? "#64748b" : "#a8a29e");

export const FOCUS_TECHS: Record<FrFocus, FrTech[]> = {
  all: ["solar", "wind_onshore", "wind_offshore", "storage"],
  solar: ["solar", "storage"],
  wind: ["wind_onshore", "wind_offshore"],
};

export const FR_SOURCE = (asOf: string) => `Source: Registre national des installations de production et de stockage d'électricité (RTE, Enedis, EDF SEI; ODRÉ, Licence Ouverte 2.0), snapshot of ${asOf}; processed by Wattlas.`;
export const FR_MARKET_SOURCE = "Source: Energy-Charts (Fraunhofer ISE), day-ahead prices and generation for the France bidding zone, CC BY 4.0; capture prices computed by Wattlas.";
export const FR_GEO_SOURCE = "Boundaries © IGN Admin Express (Licence Ouverte 2.0).";

export const gw = (mw: number) => (Math.abs(mw) >= 1000 ? `${(mw / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW` : `${Math.round(mw).toLocaleString("en-GB")} MW`);
export const frDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Loads the three French files; `null` while loading, `false` when they are missing. */
export function useFrance(version: string, base = "/data"): FrData | null | false {
  const [d, setD] = useState<FrData | null | false>(null);
  useEffect(() => {
    let on = true;
    const get = (n: string) => fetch(`${base}/fr/${n}?v=${version}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
    Promise.all([get("overview.json"), get("sites.json"), get("departments.geojson")])
      .then(([overview, sites, geo]) => on && setD({ overview, sites, geo }))
      .catch(() => on && setD(false));
    return () => {
      on = false;
    };
  }, [version, base]);
  return d;
}

export function sum(xs: number[]) {
  return xs.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
}

// ---------- tenders.json (contract fr-0.3) ----------
export interface FrTenderDetails {
  avg_mw?: number;
  avg_turbines?: number;
  turbine_mw?: number;
  repowering_mw?: number;
  top_maker?: [string, number];
  makers?: [string, number][];
  community_financing?: { bids: number; awards: number; bids_share: number; awards_share: number };
  shared_governance?: { bids: number; awards: number; bids_share: number; awards_share: number };
  land_type_counts?: Record<"urban" | "natural" | "agricultural" | "degraded", [number, number]>;
  land_type_price?: { bids: Record<string, number>; awards: Record<string, number> };
  price_spread?: { bids: { q1: number; median: number; q3: number; wavg: number }; awards: { q1: number; median: number; q3: number; wavg: number } };
  parents?: { bids?: [string, number][]; awards?: [string, number][] };
}
export interface FrTenderRound extends FrTenderPeriod {
  list_rows: number;
  list_mw: number;
  median_mw: number | null;
  small_share: number | null;
  attributed_share: number | null;
  wind_share: number | null;
  matched_mw: number;
  matched_awards: number;
  details: FrTenderDetails;
}
export interface FrTenderProject {
  family: FrTenderFamily;
  period: number;
  result_date: string;
  rank: number;
  mw: number;
  technology: "wind" | "solar";
  project: string;
  company: string;
  group: string | null;
  match: null | { method: "commune_and_size" | "unique_size"; unit_id: string; commissioned: string; municipality: string | null; department_code: string | null; region: string | null };
}
export interface FrTendersFile {
  as_of: string;
  register_as_of: string;
  periods: FrTenderRound[];
  groups: { family: FrTenderFamily; group: string; mw: number; share: number; awards: number; periods: number[] }[];
  projects: FrTenderProject[];
  small_projects: { count: number; mw: number };
  support: { family: FrTenderFamily; award_price: number; period: number; capture_12m: number | null; top_up: number | null; awarded_mw: number }[];
  name_min_mw: number;
}

export function useFranceTenders(version: string, base = "/data"): FrTendersFile | null | false {
  const [d, setD] = useState<FrTendersFile | null | false>(null);
  useEffect(() => {
    let on = true;
    fetch(`${base}/fr/tenders.json?v=${version}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((x) => on && setD(x))
      .catch(() => on && setD(false));
    return () => {
      on = false;
    };
  }, [version, base]);
  return d;
}
export const LAND_LABEL: Record<string, string> = { urban: "Urban zone (cas 1)", natural: "Natural zone (cas 2)", agricultural: "Agricultural zone (cas 2 bis)", degraded: "Degraded land (cas 3)", cas4: "Cas 4", mixed: "Mixed" };

// ---------- players.json, economics.json, grid.json (contract fr-0.4) ----------
export function useFrJson<T>(name: string, version: string, base = "/data"): T | null | false {
  const [d, setD] = useState<T | null | false>(null);
  useEffect(() => {
    let on = true;
    fetch(`${base}/fr/${name}?v=${version}`)
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      // Files built before the strict-JSON check (Dec 2026) could hold a bare NaN.
      .then((t) => JSON.parse(t.replace(/:\s*NaN\b/g, ": null")))
      .then((x) => on && setD(name === "grid.json" ? (normGrid(x) as T) : x))
      .catch(() => on && setD(false));
    return () => {
      on = false;
    };
  }, [name, version, base]);
  return d;
}

export interface FrDeal { id: string; date: string; technology: string; stage: string | null; mw: number | null; seller: string | null; seller_type: string | null; buyer: string; buyer_type: string; price: string | null; note?: string; flow?: "entry" | "exit"; status?: string; scope?: string; source: string; source_url: string }
export interface FrPlayers {
  as_of: string;
  repower_years: number;
  wind_farms?: {
    count: number;
    stages: Record<string, number>;
    with_group: number;
    groups: { group: string; operating: number; construction: number; permitting: number; ending: number; mw_est: number; regions: string[] }[];
    regions: { region: string; operating: number; construction: number; permitting: number; ending: number }[];
    pipeline: { name: string; group: string | null; commune: string; department: string; region: string | null; stage: string; state: string; authorised: string | null }[];
  };
  repowering?: {
    mw: number;
    sites: number;
    fleet_share: number;
    by_region: { region: string; mw: number; sites: number }[];
    by_department: { code: string; name: string; mw: number; sites: number }[];
    by_year: { year: number; mw: number }[];
    sites_list: { mw: number; year: number; municipality: string; department_code: string; region: string; group: string | null }[];
  };
  conversion?: { family: FrTenderFamily; period: number; parent: string; award_share: number; bid_share: number | null; ratio: number | null }[];
  deals?: { notes: string[]; deals: FrDeal[] };
}
export interface FrEconomics {
  inflation: number;
  hurdle_source: string;
  families: {
    family: "wind" | "solar_ground" | "solar_roof";
    label: string;
    assumptions: Record<string, number | string | number[]>;
    capacity_factor: number;
    cf_from_register: boolean;
    rounds: { period: number; result_date: string; award_price: number; irr: number | null; npv_eur_kw: number; breakeven_capex: number }[];
    sensitivities: { case: string; irr: number | null; delta: number | null }[];
  }[];
}

export interface FrGrid {
  constraints?: { count: number; by_region: { region: string; n: number }[]; rows: { region: string; element: string; max_mw: number | null; substations: { name: string; share: number | null }[]; specificity: string | null; occurrence: string | null; duration: string | null; lasting: string | null; lat: number | null; lon: number | null }[] };
  regional?: { region: string; re_installed_mw: number | null; to_compensate_mw: number | null; not_evacuated_mwh: Record<string, number | null> }[];
  projects?: { as_of_label: string | null; rows: { region: string; technology: string; grid: string; mw: number | null }[] };
  substations?: { count: number; share_top20: number; top: { name: string; department_code: string | null; region: string | null; solar: number; wind_onshore: number; storage: number; total: number }[] };
}

// RTE / ODRÉ grid files write regions in capitals and technologies in French.
const REGIONS = ["Auvergne-Rhône-Alpes", "Bourgogne-Franche-Comté", "Bretagne", "Centre-Val de Loire", "Corse", "Grand Est", "Hauts-de-France", "Île-de-France", "Normandie", "Nouvelle-Aquitaine", "Occitanie", "Pays de la Loire", "Provence-Alpes-Côte d'Azur", "Guadeloupe", "Martinique", "Guyane", "La Réunion", "Mayotte"];
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").toUpperCase().trim();
const REGION_BY_PLAIN = new Map(REGIONS.map((r) => [plain(r), r]));
/** "NOUVELLE-AQUITAINE" → "Nouvelle-Aquitaine"; unknown names pass through. */
export const frRegion = (r: string | null | undefined) => (r ? (REGION_BY_PLAIN.get(plain(r)) ?? r) : "–");
const GRID_TECH: Record<string, string> = { SOLAIRE: "Solar", "EOLIEN TERRESTRE": "Onshore wind", "EOLIEN EN MER": "Offshore wind", BIOENERGIES: "Bioenergy", HYDRAULIQUE: "Hydro", STOCKAGE: "Batteries" };
export const frGridTech = (t: string | null | undefined) => (t ? (GRID_TECH[plain(t)] ?? t) : "Other");
/** "31_12_2024" → "31 Dec 2024" */
export const frLabelDate = (s: string | null | undefined) => {
  const m = s?.match(/^(\d{2})[_ /.-](\d{2})[_ /.-](\d{4})$/);
  return m ? frDate(`${m[3]}-${m[2]}-${m[1]}`) : (s ?? "");
};

/** Clean RTE labels once, for every page and report that reads grid.json. */
export function normGrid(g: FrGrid): FrGrid {
  const c = g.constraints;
  const regMap = (rows: { region: string; n: number }[]) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(frRegion(r.region), (m.get(frRegion(r.region)) ?? 0) + r.n);
    return [...m].map(([region, n]) => ({ region, n })).sort((a, b) => b.n - a.n);
  };
  return {
    ...g,
    constraints: c && { ...c, by_region: regMap(c.by_region), rows: c.rows.map((r) => ({ ...r, region: frRegion(r.region) })) },
    regional: g.regional?.map((r) => ({ ...r, region: frRegion(r.region) })),
    projects: g.projects && { ...g.projects, as_of_label: g.projects.as_of_label ? frLabelDate(g.projects.as_of_label) : null, rows: g.projects.rows.map((r) => ({ ...r, region: frRegion(r.region), technology: frGridTech(r.technology) })) },
    substations: g.substations && { ...g.substations, top: g.substations.top.map((x) => ({ ...x, region: x.region ? frRegion(x.region) : x.region })) },
  };
}
export const frGridTechColor = (t: string) => (/sol|photo/i.test(t) ? frColor("solar") : /mer|offshore/i.test(t) ? frColor("wind_offshore") : /eol|éol|wind/i.test(t) ? frColor("wind_onshore") : /stock|batt/i.test(t) ? frColor("storage") : /hydr/i.test(t) ? frColor("hydro") : frColor("biomass"));
