// Data catalogue (WP43): one description of every published dataset, used by
// /catalog.json (machines), /llms.txt (AI agents) and the /data page (people).
// Server only: reads the manifest and the hub index at build time.
import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Manifest } from "./types";
import { SITE_URL } from "./site";

const DATA = path.join(process.cwd(), "public", "data");

const LICENCES = {
  mastr: { name: "Datenlizenz Deutschland – Namensnennung – Version 2.0", id: "DL-DE-BY-2.0", url: "https://www.govdata.de/dl-de/by-2-0" },
  bkg: { name: "Datenlizenz Deutschland – Namensnennung – Version 2.0", id: "DL-DE-BY-2.0", url: "https://www.govdata.de/dl-de/by-2-0" },
  bnetza: { name: "Datenlizenz Deutschland – Namensnennung", id: "DL-DE-BY", url: "https://www.govdata.de/dl-de/by-2-0" },
  ccby: { name: "Creative Commons Attribution 4.0", id: "CC-BY-4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
} as const;

export interface Dataset {
  id: string;
  title: string;
  description: string;
  format: "parquet" | "json" | "geojson";
  url: string;
  rows?: number;
  bytes?: number;
  update: string;
  licence: { name: string; id: string; url: string };
  attribution: string;
}

export interface Catalog {
  name: string;
  description: string;
  site: string;
  contract: string;
  contract_url: string;
  as_of: string;
  generated_at: string;
  datasets: Dataset[];
  day_files: { first: string | null; last: string | null; count: number; url_template: string };
  how_to: Record<string, string>;
}

async function json<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path.join(DATA, file), "utf8")) as T;
  } catch {
    return null;
  }
}

const MASTR_ATTR = "© Bundesnetzagentur, DL-DE-BY-2.0, Marktstammdatenregister; processed by Wattlas";

const BNETZA_ATTR = "Bundesnetzagentur, Ausschreibungen Wind an Land; MaStR © Bundesnetzagentur, DL-DE-BY-2.0; processed by Wattlas";

const DESCRIPTIONS: Record<string, Omit<Dataset, "id" | "url" | "rows" | "bytes" | "update">> = {
  "kpis.json": { title: "Headline numbers per technology", description: "Installed, planned and added-this-year capacity (kW) and unit counts per technology.", format: "json", licence: LICENCES.mastr, attribution: MASTR_ATTR },
  "units.parquet": { title: "Units of 100 kW and more", description: "Every solar, wind, storage, biomass and hydro unit of 100 kW or more: technology, status, capacity, dates, location (where public), operator (companies, from 1 MW).", format: "parquet", licence: LICENCES.mastr, attribution: MASTR_ATTR },
  "summary.parquet": { title: "Totals for all units", description: "Unit counts and capacity (kW) for all 9.6 million units by technology, status, size class, state, district and commissioning month.", format: "parquet", licence: LICENCES.mastr, attribution: MASTR_ATTR },
  "boundaries/states.geojson": { title: "State boundaries", description: "Generalised state outlines with key, name and area (km²).", format: "geojson", licence: LICENCES.bkg, attribution: "© GeoBasis-DE / BKG (2026)" },
  "boundaries/districts.geojson": { title: "District boundaries", description: "Generalised district outlines with key, name and area (km²).", format: "geojson", licence: LICENCES.bkg, attribution: "© GeoBasis-DE / BKG (2026)" },
  "monitor/buildout.json": { title: "Build-out per year", description: "Installed, added and retired capacity (MW) per year since 1990, nationally and per district, for every technology.", format: "json", licence: LICENCES.mastr, attribution: MASTR_ATTR },
  "monitor/points.json": { title: "Plants of 1 MW and more", description: "Coordinates, commissioning year, technology and capacity of plants in operation (public locations only), plus planned onshore wind turbines.", format: "json", licence: LICENCES.mastr, attribution: MASTR_ATTR },
  "monitor/stats.json": { title: "Monitor analyses", description: "2030 targets, year-to-date curves, solar by type, turbine sizes, battery storage, states (with area and population), top districts, repowering.", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; population © GeoBasis-DE / BKG (2026)` },
  "auctions/onshore.json": { title: "Onshore wind auctions: rounds and winners", description: "Every onshore wind auction round since May 2019: ceiling, lowest, average and highest award value, estimated full-load hours, site quality, correction factor and received value; merit order per round; winners by company group and bidder type per year; operating capacity by group.", format: "json", licence: LICENCES.bnetza, attribution: BNETZA_ATTR },
  "auctions/solar.json": { title: "Solar and innovation auctions: rounds and winners", description: "Ground-mounted solar rounds since 2019 and innovation rounds (solar + battery): prices, ceiling, awarded capacity; since 2023 winners by company group, portfolios, batteries on site, trackers, special sites, estimated yield and companies active in wind and solar.", format: "json", licence: LICENCES.bnetza, attribution: BNETZA_ATTR },
  "auctions/solar_awards.json": { title: "Solar and innovation awards", description: "One row per solar or innovation award since 2023: round, bidder (companies only), company group and type, kW, state, district, link to MaStR, battery on site, tracker share, estimated yield, grid voltage.", format: "json", licence: LICENCES.bnetza, attribution: BNETZA_ATTR },
  "auctions/company_facts.json": { title: "Company facts: business models, finance, exits", description: "Hand-checked, sourced notes on the leading auction winners (develop-and-sell vs IPP, project vs corporate finance), retreats and insolvencies, and turbine makers' worldwide installations (GWEC). Every entry links its sources.", format: "json", licence: LICENCES.ccby, attribution: "Wattlas, compiled from the linked company and press sources" },
  "auctions/market_risk.json": { title: "Market risk: prices, backlog, exposure", description: "Per wind and solar round: ceiling, average award, awarded and running capacity, unbuilt capacity and (wind) the 36-month deadline; unbuilt awards held by companies in insolvency or restructuring; submitted bids vs volume from BNetzA press releases.", format: "json", licence: LICENCES.bnetza, attribution: BNETZA_ATTR },
  "auctions/players.json": { title: "Players worldwide", description: "Utilities, IPPs, investors and developers active in Germany's wind and solar auctions: staff, revenue, EBITDA, net debt, capacity, markets abroad, generation mix, momentum with reasons, and their German awards and fleet. Every company carries source links.", format: "json", licence: LICENCES.ccby, attribution: "Wattlas, compiled from the linked company reports; German figures © Bundesnetzagentur" },
  "grid/grid.json": { title: "Grid: operators, control areas, demand, congestion", description: "Large wind, solar and storage capacity by grid operator, TSO control area and voltage level; dominant control area and capacity per district; large electricity consumers (operating and planned) with locations; congestion costs, curtailment facts and connection rules with sources.", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; context facts from the linked sources` },
  "grid/redispatch.json": { title: "TSO redispatch (aggregated)", description: "Monthly redispatch by the four German TSOs since 2021: renewables curtailed, conventional plants reduced and increased, countertrading; per TSO and year; top substations and plants of the last 12 months. Aggregates only.", format: "json", licence: { name: "Netztransparenz.de terms (aggregated facts)", id: "NTP-terms", url: "https://www.netztransparenz.de/" }, attribution: "Netztransparenz.de (German TSOs), processed by Wattlas" },
  "grid/flows.json": { title: "Cross-border flows", description: "Physical flows between Germany-Luxembourg and 11 neighbouring bidding zones: monthly net import per neighbour, last-12-month imports and exports, average net import by hour of day.", format: "json", licence: { name: "ENTSO-E Transparency Platform terms", id: "ENTSOE-terms", url: "https://transparency.entsoe.eu/" }, attribution: "ENTSO-E Transparency Platform, processed by Wattlas" },
  "auctions/runup.json": { title: "Auction run-up", description: "Days from the bid date to the MaStR registration of each awarded wind turbine's permit and unit (with permit deadlines), first registration of awarded solar parks, and weekly registration waves.", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; ${BNETZA_ATTR}` },
  "costs/costs.json": { title: "Cost benchmarks: onshore wind and solar PV", description: "Investment and operating costs by component, one row per source (Deutsche WindGuard, Fraunhofer ISE, Danish Energy Agency, IRENA) with original value, price basis and a converted euro value, trends, Danish projections to 2050 and our average award prices per year.", format: "json", licence: { name: "Cited study figures; DEA CC BY 4.0, IRENA free use with acknowledgement", id: "cited-figures", url: "https://mastr-radar.vercel.app/costs/wind" }, attribution: "Deutsche WindGuard (2024); Fraunhofer ISE (2024, 2021, 2018); Danish Energy Agency Technology Data (CC BY 4.0); IRENA (2025); compiled by Wattlas" },
  "outlook/supply.json": { title: "Build-out targets, scenarios and trend", description: "Capacity targets in law (EEG 2023, WindSeeG), grid-plan scenarios (NEP 2025 A/B/C) and benchmarks (Agora, Climate Action Tracker, Climate Analytics, IEA shares) against the register trend; on-track check for 2030.", format: "json", licence: LICENCES.ccby, attribution: "EEG 2023, WindSeeG; BNetzA Szenariorahmen 2025; IEA Renewables 2025 (CC BY 4.0); Agora Energiewende; Climate Action Tracker; Climate Analytics; register trend: Marktstammdatenregister © Bundesnetzagentur (DL-DE-BY-2.0); compiled by Wattlas" },
  "outlook/demand.json": { title: "Electricity demand by sector, history and scenarios", description: "Net consumption by sector 2020–2024 (AG Energiebilanzen), NEP 2025 sector and sub-sector demand for 2037 and 2045 (heat pumps, EVs, trucks, data centres, electrolysis, district heat), 2030 demand benchmarks, electricity by use, EV stock, heat pump sales and heating mix.", format: "json", licence: LICENCES.ccby, attribution: "AG Energiebilanzen; BNetzA Szenariorahmen 2025; KBA; BWP; BDEW; compiled by Wattlas" },
  "datacentres/sites.json": { title: "Data centres in Germany", description: "Announced data-centre projects (capacity, status, investment, source), sites mapped in OpenStreetMap, IT capacity by state (Bitkom/Borderstep) and national figures (capacity, electricity, AI share, register facts).", format: "json", licence: { name: "Open Database License 1.0 (OpenStreetMap sites); other figures cited with source", id: "ODbL-1.0", url: "https://opendatacommons.org/licenses/odbl/1-0/" }, attribution: "© OpenStreetMap contributors (ODbL); Bitkom/Borderstep; company and press reports; compiled by Wattlas" },
  "datacentres/siting.json": { title: "Data-centre siting screen by district", description: "Per district: distance to extra-high-voltage substations, internet exchange points and large rivers, wind and solar per km², people per km² and mapped data centres nearby, as percentiles and a weighted score.", format: "json", licence: LICENCES.ccby, attribution: "Power grid © OpenStreetMap contributors via PyPSA-Eur; Natural Earth; © GeoBasis-DE / BKG; Marktstammdatenregister © Bundesnetzagentur; screen by Wattlas" },
  "datacentres/economics.json": { title: "Data centres: needs, costs, permits, workforce", description: "Per MW of IT: grid, electricity, water, land and staff; European capex and opex benchmarks (KPMG); announced investment per MW; permit steps with law, authority and typical duration; workforce notes.", format: "json", licence: LICENCES.ccby, attribution: "KPMG; Bitkom/Borderstep; EnEfG and federal law; press reports; compiled by Wattlas" },
  "costs/profitability.json": { title: "Profitability of awarded wind and solar projects (model)", description: "Per award: estimated investment (WindGuard formula for wind, Fraunhofer ISE and Danish Energy Agency for solar), revenue from the award price and our yield model, project and equity IRR, value per kW, full-life IRR, merchant-case IRRs (award as floor plus market upside) and the highest affordable investment; by round, by state, sensitivities; SMARD capture prices (yearly since 2019 and last 12 months) and the merchant price path (Ariadne scenario).", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; ${BNETZA_ATTR}; costs: Deutsche WindGuard, Fraunhofer ISE, Danish Energy Agency (CC BY 4.0); market values: Bundesnetzagentur | SMARD.de (CC BY 4.0); merchant price path: Kopernikus-Projekt Ariadne (2025), CC BY 4.0; model by Wattlas` },
  "auctions/colocation.json": { title: "Wind with batteries or solar (co-location)", description: "Batteries and ground-mounted solar parks at the same grid connection location as onshore wind, or within 500 m of a turbine: capacity, energy, status, year, wind capacity nearby, award rounds, location (companies only).", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; ${BNETZA_ATTR}` },
  "snapshots.json": { title: "Daily snapshots (history)", description: "Index of dated copies of all explorer files (GitHub Release assets, tar + zstd), newest first, for reproducible answers and 'what changed since'.", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; each snapshot keeps the licences of its files` },
  "hubs/hubs.json": { title: "Multi-asset hubs", description: "Places where at least three asset types meet within 2 km (wind, solar parks, batteries, gas or hydrogen plants, electrolysers, gas storage, large consumers): parts with units, MW and planned units, anchors, operators.", format: "json", licence: LICENCES.mastr, attribution: MASTR_ATTR },
  "hubs/siting.json": { title: "Siting screen for hubs", description: "Per district: wind and solar parks per km², curtailed renewables nearby, distance to the hydrogen core network, extra-high-voltage substations and gas pipelines, large consumers and hydrogen demand; percentile scores and a weighted total.", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; networks: see hubs/infrastructure.json` },
  "hubs/infrastructure.json": { title: "Infrastructure layers: power grid, gas, hydrogen", description: "Extra-high-voltage lines and substations (OpenStreetMap via PyPSA-Eur), gas transmission pipelines (SciGRID_gas), hydrogen core network segments (schematic) and connecting hydrogen projects (Bundesnetzagentur).", format: "json", licence: { name: "ODbL 1.0 (power grid); CC BY 4.0 (gas); DL-DE-BY (hydrogen)", id: "ODbL-1.0", url: "https://opendatacommons.org/licenses/odbl/1-0/" }, attribution: "© OpenStreetMap contributors (ODbL) via PyPSA-Eur; SciGRID_gas, DLR (CC BY 4.0); Bundesnetzagentur, Wasserstoff-Kernnetz; processed by Wattlas" },
  "outlook/outlook.json": { title: "Outlook: repowering and auctions", description: "Wind turbines past EEG support and the next wave by district with locations, models, owners and retirements; permitted wind without an award, next bid dates and recent prices.", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; ${BNETZA_ATTR}` },
  "outlook/targets.json": { title: "Repowering targets (onshore wind)", description: "Old onshore wind parks per owner company and district (turbines of 1 MW or more, 15 years or older): owner type, single-site company, EEG end, model, wind speed, planned turbines nearby, illustrative repowering potential, location (companies only).", format: "json", licence: LICENCES.mastr, attribution: MASTR_ATTR },
  "auctions/strategy.json": { title: "Parks, player strategies and transactions", description: "Onshore wind parks built from several auction awards (grid connection point), per company group volume, turbine standardisation and whether it keeps or sells what it won, register-visible changes of hands, and a hand-checked list of public German wind and solar deals with sources.", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; ${BNETZA_ATTR}; deals: company and press releases as linked` },
  "auctions/pipeline.json": { title: "Competitor pipeline tracker", description: "Onshore wind and solar parks of 1 MW or more by register stage (registered, permitted, awarded, built in the last 12 months) per company group, by state and owner type, plus new permits of the last 90 days (companies only).", format: "json", licence: LICENCES.mastr, attribution: `${MASTR_ATTR}; ${BNETZA_ATTR}` },
  "dictionary.json": { title: "Data dictionary", description: "Every published file and field with meaning, type, unit, caveats, licences, glossary and starter queries. Checked against the files on every update; the source of /llms-full.txt and /schema.json.", format: "json", licence: LICENCES.ccby, attribution: "Wattlas" },
  "auctions/awards.json": { title: "Onshore wind awards", description: "One row per award since May 2019: round, bidder (companies only), company group and type, kW, state, turbines in MaStR and in operation, maker, model, hub height, rotor, estimated wind, full-load hours, site quality, correction factor and received value.", format: "json", licence: LICENCES.bnetza, attribution: BNETZA_ATTR },
};

export async function buildCatalog(): Promise<Catalog> {
  const manifest = await json<Manifest>("manifest.json");
  const days = await json<{ first: string | null; last: string | null; dates: string[] }>("days/index.json");
  const files = manifest?.files ?? [];
  const datasets: Dataset[] = files
    .filter((f) => DESCRIPTIONS[f.name])
    .map((f) => ({
      id: f.name.replace(/[/.]/g, "-"),
      url: `${SITE_URL}/data/${f.name}`,
      rows: f.rows,
      bytes: f.bytes,
      update: "daily",
      ...DESCRIPTIONS[f.name],
    }));
  datasets.push(
    {
      id: "days-index",
      title: "Day files: index",
      description: "List of available day files (last 12 months).",
      format: "json",
      url: `${SITE_URL}/data/days/index.json`,
      update: "daily",
      licence: LICENCES.ccby,
      attribution: "Bundesnetzagentur | SMARD.de; Deutscher Wetterdienst",
    },
    {
      id: "days-stations",
      title: "Weather stations",
      description: "DWD station ids, coordinates and names used in the day files.",
      format: "json",
      url: `${SITE_URL}/data/days/stations.json`,
      update: "daily",
      licence: LICENCES.ccby,
      attribution: "Deutscher Wetterdienst",
    },
  );
  return {
    name: "Wattlas data",
    description:
      "Open data on Germany's renewable energy units (Marktstammdatenregister), with quarter-hourly generation and demand (SMARD) and weather (DWD), cleaned, checked and updated daily.",
    site: SITE_URL,
    contract: manifest?.contract_version ?? "unknown",
    contract_url: "https://github.com/JURenewables/mastr-radar/blob/main/docs/contracts.md",
    as_of: manifest?.as_of ?? "unknown",
    generated_at: manifest?.generated_at ?? "unknown",
    datasets,
    day_files: {
      first: days?.first ?? null,
      last: days?.last ?? null,
      count: days?.dates.length ?? 0,
      url_template: `${SITE_URL}/data/days/{YYYY-MM-DD}.json`,
    },
    how_to: {
      python: `import pandas as pd\nunits = pd.read_parquet("${SITE_URL}/data/units.parquet")`,
      duckdb: `SELECT technology, sum(capacity_kw)/1e6 AS gw FROM '${SITE_URL}/data/summary.parquet' WHERE status = 'operating' GROUP BY 1;`,
      curl: `curl ${SITE_URL}/data/days/${days?.last ?? "2026-10-30"}.json`,
    },
  };
}
