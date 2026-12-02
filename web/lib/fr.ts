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
