// MCP tools v2 (contract v1.10, WP81): typed tools for the common questions,
// so agents need no SQL. Every input is validated and quoted before it
// reaches the read-only query engine.
import { readFileSync } from "node:fs";
import path from "node:path";

import { DATA_DIR, runSelect } from "./engine";

export class InputError extends Error {}

const TECH = ["solar", "wind_onshore", "wind_offshore", "storage", "biomass", "hydro"] as const;
const STATUS = ["operating", "planned", "temporarily_shut_down", "permanently_shut_down"] as const;
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const num = (v: unknown, name: string, lo: number, hi: number): number | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new InputError(`'${name}' must be a number between ${lo} and ${hi}.`);
  return n;
};
const str = (v: unknown, name: string, max = 120): string | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || v.length > max) throw new InputError(`'${name}' must be text of at most ${max} characters.`);
  return v.trim();
};

interface Region { key: string; name: string; km2: number; level: "state" | "district" }
let regions: Region[] | null = null;
function allRegions(): Region[] {
  if (regions) return regions;
  const read = (f: string, level: Region["level"]) =>
    (JSON.parse(readFileSync(path.join(DATA_DIR, "boundaries", f), "utf8")) as GeoJSON.FeatureCollection).features.map((x) => ({
      key: String(x.properties?.key),
      name: String(x.properties?.name),
      km2: Number(x.properties?.area_km2) || 0,
      level,
    }));
  regions = [...read("states.geojson", "state"), ...read("districts.geojson", "district")];
  return regions;
}
function region(name: string, level: Region["level"]): Region {
  const n = name.toLowerCase();
  const all = allRegions().filter((r) => r.level === level);
  const hit = all.find((r) => r.name.toLowerCase() === n) ?? all.filter((r) => r.name.toLowerCase().includes(n))[0];
  if (!hit) throw new InputError(`No ${level} named '${name}'. Use the German name, e.g. ${level === "state" ? "'Niedersachsen'" : "'Nordfriesland'"}.`);
  return hit;
}

export interface Result { files: string[]; data: unknown; caveats?: string[] }

export const TOOLS_V2 = [
  {
    name: "find_units",
    title: "Find units",
    description:
      "Find generation and storage units (100 kW and more, with name, capacity, dates, location and operator where public) by technology, status, region, size and commissioning period, plus totals. Totals for all sizes, including small rooftop units, come from the summary table. Example: wind and solar units commissioned in March 2026.",
    inputSchema: {
      type: "object",
      properties: {
        technology: { type: "array", items: { type: "string", enum: TECH }, description: "One or more technologies (default: all)." },
        status: { type: "string", enum: STATUS },
        state: { type: "string", description: "German state name, e.g. 'Bayern'." },
        district: { type: "string", description: "District (Kreis) name, e.g. 'Nordfriesland'." },
        min_mw: { type: "number", minimum: 0 },
        max_mw: { type: "number", minimum: 0 },
        commissioned_from: { type: "string", format: "date", description: "YYYY-MM-DD" },
        commissioned_to: { type: "string", format: "date", description: "YYYY-MM-DD" },
        limit: { type: "integer", minimum: 1, maximum: 500, default: 50 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "auction_round",
    title: "Auction round",
    description: "Results of one German auction round: volume, bids, awards, lowest/average/highest award price, ceiling, awarded capacity. Technology wind (onshore), solar (ground-mounted, first segment) or innovation.",
    inputSchema: {
      type: "object",
      properties: {
        technology: { type: "string", enum: ["wind", "solar", "innovation"] },
        bid_date: { type: "string", format: "date", description: "Bid date YYYY-MM-DD (default: latest round)." },
      },
      required: ["technology"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "auction_winners",
    title: "Auction winners",
    description: "Awards of an auction round (or all rounds of a company group): bidder group, type, capacity, state, and for wind the turbine and estimated yield.",
    inputSchema: {
      type: "object",
      properties: {
        technology: { type: "string", enum: ["wind", "solar", "innovation"] },
        bid_date: { type: "string", format: "date", description: "Bid date YYYY-MM-DD (default: latest round unless 'group' is given)." },
        group: { type: "string", description: "Company group, matched case-insensitively (e.g. 'RWE')." },
        limit: { type: "integer", minimum: 1, maximum: 500, default: 100 },
      },
      required: ["technology"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "company_profile",
    title: "Company profile",
    description: "A company or group: auction awards by year and technology, capacity it operates in the register (units of 1 MW or more, legal entities), the players profile (staff, earnings, debt, markets) and hand-checked facts where listed. Names are matched as text, so check that the matches are the company you mean.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string", description: "Company or group name, e.g. 'Enercon', 'RWE', 'Energiekontor'." } },
      required: ["name"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "region_profile",
    title: "Region profile",
    description: "A German state or district: capacity in operation and planned per technology (all sizes), added in the last 12 months, capacity per km².",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", description: "German state name, e.g. 'Schleswig-Holstein'." },
        district: { type: "string", description: "District name, e.g. 'Dithmarschen'." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "grid_redispatch",
    title: "Grid redispatch",
    description: "Monthly redispatch by the German transmission system operators (energy reduced and increased, renewables curtailed, countertrading) and the substations where renewables were curtailed most in the last 12 months. Aggregates only.",
    inputSchema: {
      type: "object",
      properties: { months: { type: "integer", minimum: 1, maximum: 60, default: 24 } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "cross_border_flows",
    title: "Cross-border flows",
    description: "Physical electricity flows between Germany-Luxembourg and its neighbours: monthly net import per neighbour (GWh) and imports/exports over the last 12 months.",
    inputSchema: {
      type: "object",
      properties: { neighbour: { type: "string", description: "Bidding zone code, e.g. FR, NL, DK1, PL (default: all)." } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "whats_new",
    title: "What's new",
    description: "Units of 100 kW and more registered in the Marktstammdatenregister since a date: totals per technology and status, and the largest new registrations.",
    inputSchema: {
      type: "object",
      properties: {
        since: { type: "string", format: "date", description: "YYYY-MM-DD" },
        technology: { type: "string", enum: TECH },
      },
      required: ["since"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "energy_outlook",
    title: "Energy outlook",
    description: "Germany's renewable targets in law, the on-track check for 2030 (installed, needed and trend GW per year), capacity scenarios and benchmarks (NEP 2025 A/B/C, Agora, Climate Action Tracker, Climate Analytics, IEA shares), and electricity demand: history by sector, 2030 benchmarks and NEP sector/sub-sector demand (heat pumps, EVs, trucks, data centres, electrolysis) for 2037 and 2045, plus EV stock and heat pump sales.",
    inputSchema: {
      type: "object",
      properties: {
        part: { type: "string", enum: ["supply", "demand", "all"], description: "Which part (default: all)." },
        technology: { type: "string", enum: ["solar", "wind_onshore", "wind_offshore", "biomass"], description: "Limit supply rows to one technology." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "data_centres",
    title: "Data centres",
    description: "German data centres: IT capacity by state (operating 2026, under construction), national figures (capacity, electricity use, AI share, forecasts), announced large projects (operator, town, MW, status, investment), the best districts in the siting screen, and needs and costs per MW, permits and workforce.",
    inputSchema: {
      type: "object",
      properties: {
        part: { type: "string", enum: ["market", "projects", "siting", "economics", "all"], description: "Which part (default: all)." },
        state: { type: "string", description: "Limit to one German state, e.g. 'Hessen'." },
        top: { type: "integer", minimum: 1, maximum: 50, default: 10, description: "Number of siting districts." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "project_economics",
    title: "Project economics of awarded projects",
    description: "Modelled returns of past onshore wind and solar auction awards (Wattlas model, pre-tax, nominal, per kW): project and equity IRR, NPV and capex, by round and by state, in the EEG-then-merchant case (the higher of award and market value in the EEG years, then merchant sales to the end of the land-lease term) and the EEG-then-PPA case. Also the assumptions with sources, the merchant price path (SMARD actuals for past years, then the open Ariadne scenario × today's capture rates) and sensitivities of a representative project. No forecast of EEG or award prices.",
    inputSchema: {
      type: "object",
      properties: {
        technology: { type: "string", enum: ["wind", "solar"], description: "wind (onshore) or solar." },
        part: { type: "string", enum: ["rounds", "states", "merchant", "assumptions", "all"], description: "Which part (default: all)." },
        bid_date: { type: "string", description: "Limit rounds to one bid date, YYYY-MM-DD." },
      },
      required: ["technology"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "competitor_pipeline",
    title: "Competitor pipeline",
    description: "Wind and large solar projects per company group by register stage (early, permitted, awarded, built in the last 12 months), MW by planned commissioning year, top states, and new permits of the last 90 days. Groups via the MaStR operator IDs and hand-checked group rules.",
    inputSchema: {
      type: "object",
      properties: {
        group: { type: "string", description: "Company group, e.g. 'RWE' (part of the name is enough)." },
        technology: { type: "string", enum: ["wind_onshore", "solar"], description: "Limit new permits to one technology." },
        top: { type: "integer", minimum: 1, maximum: 100, default: 20, description: "Number of groups (by total pipeline MW)." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "repowering_targets",
    title: "Repowering targets",
    description: "Old onshore wind parks (turbines of 1 MW or more, 15+ years) per owner company and district with seller signals: owner type, single park, small office, EEG end, turbine model, wind speed, planned turbines nearby and repowering potential MW. Legal entities only.",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", description: "German state, e.g. 'Niedersachsen'." },
        owner_type: { type: "string", description: "Filter by owner type as in the data, e.g. 'citizen/local', 'utility'." },
        single_site: { type: "boolean", description: "Only owners with a single park." },
        top: { type: "integer", minimum: 1, maximum: 200, default: 25, description: "Number of rows (by potential MW)." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "transactions",
    title: "Transactions, strategies and parks",
    description: "German wind, solar and battery storage deals since 2023 (hand-checked from company, fund, utility and advisor releases: date, stage, MW, seller, buyer, their type, price if published, source link), corporate moves and European deals touching Germany, acquisition price points in €m per MW, which developers keep or sell their awarded parks (register view plus public deals), scaling (volume vs turbine standardisation) and wind parks built from several auction awards.",
    inputSchema: {
      type: "object",
      properties: {
        part: { type: "string", enum: ["deals", "prices", "strategies", "parks", "all"], description: "Which part (default: deals)." },
        technology: { type: "string", enum: ["wind", "solar", "bess", "mixed"], description: "Limit deals to one technology." },
        company: { type: "string", description: "Limit deals to a seller or buyer (part of the name), or strategies to a group." },
        since: { type: "string", description: "Deals from this date, YYYY or YYYY-MM-DD." },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
] as const;

export const V2_NAMES = new Set<string>(TOOLS_V2.map((t) => t.name));

const readData = (f: string) => JSON.parse(readFileSync(path.join(DATA_DIR, ...f.split("/")), "utf8"));

const sel = async (sql: string, max = 500) => (await runSelect(sql, max)).rows;

export async function callV2(name: string, a: Record<string, unknown>, asOf: string): Promise<Result> {
  switch (name) {
    case "find_units": {
      const techs = a.technology === undefined ? [] : Array.isArray(a.technology) ? a.technology : [a.technology];
      for (const t of techs) if (!TECH.includes(t as (typeof TECH)[number])) throw new InputError(`Unknown technology '${String(t)}'.`);
      const status = str(a.status, "status");
      if (status && !STATUS.includes(status as (typeof STATUS)[number])) throw new InputError(`Unknown status '${status}'.`);
      const st = str(a.state, "state");
      const di = str(a.district, "district");
      const sr = st ? region(st, "state") : undefined;
      const dr = di ? region(di, "district") : undefined;
      const minMw = num(a.min_mw, "min_mw", 0, 10000);
      const maxMw = num(a.max_mw, "max_mw", 0, 10000);
      for (const k of ["commissioned_from", "commissioned_to"]) if (a[k] !== undefined && !isDate(a[k])) throw new InputError(`'${k}' must be YYYY-MM-DD.`);
      const from = a.commissioned_from as string | undefined;
      const to = a.commissioned_to as string | undefined;
      const limit = num(a.limit, "limit", 1, 500) ?? 50;
      const w: string[] = [];
      const ws: string[] = [];
      if (techs.length) {
        const list = techs.map((t) => lit(String(t))).join(",");
        w.push(`technology IN (${list})`);
        ws.push(`technology IN (${list})`);
      }
      if (status) {
        w.push(`status = ${lit(status)}`);
        ws.push(`status = ${lit(status)}`);
      }
      if (sr) {
        w.push(`state_key = ${lit(sr.key)}`);
        ws.push(`state_key = ${lit(sr.key)}`);
      }
      if (dr) {
        w.push(`district_key = ${lit(dr.key)}`);
        ws.push(`district_key = ${lit(dr.key)}`);
      }
      if (minMw !== undefined) w.push(`capacity_kw >= ${minMw * 1000}`);
      if (maxMw !== undefined) w.push(`capacity_kw <= ${maxMw * 1000}`);
      if (from) {
        w.push(`commissioning_date >= DATE ${lit(from)}`);
        ws.push(`commissioning_month >= ${lit(from.slice(0, 7))}`);
      }
      if (to) {
        w.push(`commissioning_date <= DATE ${lit(to)}`);
        ws.push(`commissioning_month <= ${lit(to.slice(0, 7))}`);
      }
      const where = w.length ? `WHERE ${w.join(" AND ")}` : "";
      const whereS = ws.length ? `WHERE ${ws.join(" AND ")}` : "";
      const units = await sel(
        `SELECT unit_id, name, technology, status, round(capacity_kw/1000, 3) AS mw, commissioning_date, planned_commissioning_date, state, district, municipality, lat, lon, operator_name, manufacturer, turbine_model, hub_height_m, storage_capacity_kwh FROM units ${where} ORDER BY capacity_kw DESC LIMIT ${limit}`,
      );
      const totals = await sel(`SELECT technology, state, count(*) AS units, round(sum(capacity_kw)/1000, 1) AS mw FROM units ${where} GROUP BY 1, 2 ORDER BY mw DESC`);
      const all = minMw || maxMw ? null : await sel(`SELECT technology, sum(unit_count) AS units, round(sum(capacity_kw)/1000, 1) AS mw FROM summary ${whereS} GROUP BY 1 ORDER BY mw DESC`);
      return {
        files: ["units.parquet", "summary.parquet"],
        data: { filters: { technology: techs, status, state: sr?.name, district: dr?.name, min_mw: minMw, max_mw: maxMw, commissioned_from: from, commissioned_to: to }, units, totals_units_100kw_plus: totals, totals_all_sizes: all },
        caveats: ["The unit list covers units of 100 kW and more; totals_all_sizes (from the summary table, by commissioning month) includes small units.", ...(minMw || maxMw ? ["Size filters apply to the unit list only, so totals_all_sizes is left out."] : [])],
      };
    }

    case "auction_round": {
      const tech = str(a.technology, "technology");
      if (!tech || !["wind", "solar", "innovation"].includes(tech)) throw new InputError("'technology' must be wind, solar or innovation.");
      if (a.bid_date !== undefined && !isDate(a.bid_date)) throw new InputError("'bid_date' must be YYYY-MM-DD.");
      const view = tech === "wind" ? "wind_rounds" : "solar_rounds";
      const filt = tech === "wind" ? "TRUE" : `programme = ${lit(tech)}`;
      const when = a.bid_date ? `bid_date = ${lit(a.bid_date as string)}` : `bid_date = (SELECT max(bid_date) FROM ${view} WHERE ${filt})`;
      const cols = tech === "wind"
        ? "id, bid_date, published, ceiling_ct, volume_kw, min_ct, avg_ct, max_ct, awards, awarded_kw, full_load_hours_avg, quality_pct_avg, correction_factor_avg, received_ct_est, kw_by_category"
        : "id, programme, bid_date, published, ceiling_ct, volume_kw, min_ct, avg_ct, max_ct, awards, awarded_kw, kw_by_category, co_located_share, tracker_share, specific_yield_avg";
      const rows = await sel(`SELECT ${cols} FROM ${view} WHERE ${filt} AND ${when}`, 5);
      if (!rows.length) {
        const dates = await sel(`SELECT bid_date FROM ${view} WHERE ${filt} ORDER BY bid_date DESC LIMIT 12`, 12);
        throw new InputError(`No ${tech} round on ${String(a.bid_date)}. Recent bid dates: ${dates.map((d) => d.bid_date).join(", ")}.`);
      }
      return { files: [tech === "wind" ? "auctions/onshore.json" : "auctions/solar.json"], data: rows[0], caveats: ["Prices in ct/kWh; capacity in kW. received_ct_est (wind) is the average award after the EEG site correction factor, estimated."] };
    }

    case "auction_winners": {
      const tech = str(a.technology, "technology");
      if (!tech || !["wind", "solar", "innovation"].includes(tech)) throw new InputError("'technology' must be wind, solar or innovation.");
      if (a.bid_date !== undefined && !isDate(a.bid_date)) throw new InputError("'bid_date' must be YYYY-MM-DD.");
      const group = str(a.group, "group");
      const limit = num(a.limit, "limit", 1, 500) ?? 100;
      const view = tech === "wind" ? "wind_awards" : "solar_awards";
      const w = [tech === "wind" ? "TRUE" : `programme = ${lit(tech)}`];
      if (a.bid_date) w.push(`bid_date = ${lit(a.bid_date as string)}`);
      else if (!group) w.push(`bid_date = (SELECT max(bid_date) FROM ${view} WHERE ${w[0]})`);
      if (group) w.push(`("group" ILIKE ${lit(`%${group}%`)} OR bidder ILIKE ${lit(`%${group}%`)})`);
      const cols = tech === "wind"
        ? `bid_date, bidder, "group", category, kw, state, turbines, maker, model, hub_height_m, full_load_hours, received_ct_est, kw_operating`
        : `programme, bid_date, bidder, "group", category, kw, state, district, specific_yield_kwh_kwp, co_located, kw_operating`;
      const rows = await sel(`SELECT ${cols} FROM ${view} WHERE ${w.join(" AND ")} ORDER BY bid_date DESC, kw DESC LIMIT ${limit}`);
      const sum = await sel(`SELECT count(*) AS awards, round(sum(kw)/1000, 1) AS mw FROM ${view} WHERE ${w.join(" AND ")}`, 1);
      return { files: [tech === "wind" ? "auctions/awards.json" : "auctions/solar_awards.json"], data: { total: sum[0], awards: rows }, caveats: ["Bidder groups are attributed by Wattlas from the award lists and the register; 'unattributed' means the owner behind the project company is unknown."] };
    }

    case "company_profile": {
      const name = str(a.name, "name", 80);
      if (!name || name.length < 2) throw new InputError("Give a company name of at least 2 characters.");
      const like = lit(`%${name}%`);
      const wind = await sel(`SELECT year(CAST(bid_date AS DATE)) AS year, count(*) AS awards, round(sum(kw)/1000, 1) AS mw FROM wind_awards WHERE "group" ILIKE ${like} OR bidder ILIKE ${like} GROUP BY 1 ORDER BY 1`);
      const solar = await sel(`SELECT programme, year(CAST(bid_date AS DATE)) AS year, count(*) AS awards, round(sum(kw)/1000, 1) AS mw FROM solar_awards WHERE "group" ILIKE ${like} OR bidder ILIKE ${like} GROUP BY 1, 2 ORDER BY 2, 1`);
      const units = await sel(`SELECT technology, status, count(*) AS units, round(sum(capacity_kw)/1000, 1) AS mw FROM units WHERE operator_name ILIKE ${like} AND capacity_kw >= 1000 GROUP BY 1, 2 ORDER BY mw DESC`);
      const operators = await sel(`SELECT operator_name, round(sum(capacity_kw)/1000, 1) AS mw FROM units WHERE operator_name ILIKE ${like} AND capacity_kw >= 1000 GROUP BY 1 ORDER BY mw DESC LIMIT 15`);
      const players = await sel(`SELECT name, "group", type, hq, owner, year, employees, currency, revenue, ebitda, net_debt, capacity_gw, markets, momentum, why, sources FROM players WHERE name ILIKE ${like} OR "group" ILIKE ${like} LIMIT 3`, 3);
      const facts = (JSON.parse(readFileSync(path.join(DATA_DIR, "auctions", "company_facts.json"), "utf8")).companies as { group: string }[]).filter((c) => c.group.toLowerCase().includes(name.toLowerCase()));
      if (!wind.length && !solar.length && !units.length && !players.length && !facts.length) throw new InputError(`Nothing found for '${name}'. Try the group name as it appears in the award lists (e.g. 'RWE', 'EnBW').`);
      return {
        files: ["auctions/awards.json", "auctions/solar_awards.json", "units.parquet", "auctions/players.json", "auctions/company_facts.json"],
        data: { query: name, wind_awards_by_year: wind, solar_awards_by_year: solar, operated_capacity_1mw_plus: units, matched_operators: operators, players, facts },
        caveats: ["Matched by text: check matched_operators, which can include unrelated companies with similar names. Units operated by project companies under another name are not counted."],
      };
    }

    case "region_profile": {
      const st = str(a.state, "state");
      const di = str(a.district, "district");
      if (!st === !di) throw new InputError("Give either 'state' or 'district'.");
      const r = st ? region(st, "state") : region(di!, "district");
      const col = r.level === "state" ? "state_key" : "district_key";
      const y = Number(asOf.slice(0, 4));
      const since = `${y - 1}-${asOf.slice(5, 7)}`;
      const cap = await sel(`SELECT technology, status, sum(unit_count) AS units, round(sum(capacity_kw)/1000, 1) AS mw FROM summary WHERE ${col} = ${lit(r.key)} AND status IN ('operating', 'planned') GROUP BY 1, 2 ORDER BY mw DESC`);
      const added = await sel(`SELECT technology, sum(unit_count) AS units, round(sum(capacity_kw)/1000, 1) AS mw FROM summary WHERE ${col} = ${lit(r.key)} AND status = 'operating' AND commissioning_month > ${lit(since)} GROUP BY 1 ORDER BY mw DESC`);
      const op = cap.filter((c) => c.status === "operating").reduce((s, c) => s + Number(c.mw), 0);
      return {
        files: ["summary.parquet", `boundaries/${r.level === "state" ? "states" : "districts"}.geojson`],
        data: { region: r.name, level: r.level, key: r.key, area_km2: r.km2, capacity: cap, added_last_12_months: added, operating_mw_per_km2: r.km2 ? Math.round((op / r.km2) * 1000) / 1000 : null },
        caveats: [`'Last 12 months' = commissioning months after ${since}; the most recent months are incomplete because of late registrations.`],
      };
    }

    case "grid_redispatch": {
      const months = num(a.months, "months", 1, 60) ?? 24;
      const monthly = await sel(`SELECT * FROM (SELECT month, countertrade_mwh, down_mwh, up_mwh FROM redispatch_monthly ORDER BY month DESC LIMIT ${months}) ORDER BY month`, 60);
      const top = await sel(`SELECT s.asset, s.tso, s.mwh, s.measures FROM (SELECT unnest(last_12m.renewable_substations) AS s FROM grid_redispatch) ORDER BY s.mwh DESC LIMIT 10`, 10);
      return { files: ["grid/redispatch.json"], data: { monthly, renewable_curtailment_top_substations_last_12m: top }, caveats: ["Transmission system operators only (Netztransparenz); measures by distribution grid operators are not included. Aggregates only, MWh."] };
    }

    case "cross_border_flows": {
      const nb = str(a.neighbour, "neighbour", 8)?.toUpperCase();
      const f = JSON.parse(readFileSync(path.join(DATA_DIR, "grid", "flows.json"), "utf8")) as { neighbours: string[]; monthly_net_import_gwh: Record<string, Record<string, number>>; last_12m: Record<string, unknown> };
      if (nb && !f.neighbours.includes(nb)) throw new InputError(`Unknown neighbour '${nb}'. Known: ${f.neighbours.join(", ")}.`);
      const monthly = Object.entries(f.monthly_net_import_gwh).map(([m, v]) => (nb ? { month: m, net_import_gwh: v[nb] } : { month: m, ...v }));
      return { files: ["grid/flows.json"], data: { neighbour: nb ?? "all", monthly_net_import_gwh: monthly, last_12m: nb ? { [nb]: f.last_12m[nb] } : f.last_12m }, caveats: ["Physical flows (ENTSO-E); positive = import into Germany-Luxembourg."] };
    }

    case "whats_new": {
      if (!isDate(a.since)) throw new InputError("'since' must be YYYY-MM-DD.");
      const tech = str(a.technology, "technology");
      if (tech && !TECH.includes(tech as (typeof TECH)[number])) throw new InputError(`Unknown technology '${tech}'.`);
      const w = [`registration_date >= DATE ${lit(a.since as string)}`, ...(tech ? [`technology = ${lit(tech)}`] : [])].join(" AND ");
      const totals = await sel(`SELECT technology, status, count(*) AS units, round(sum(capacity_kw)/1000, 1) AS mw FROM units WHERE ${w} GROUP BY 1, 2 ORDER BY mw DESC`);
      const largest = await sel(`SELECT name, technology, status, round(capacity_kw/1000, 2) AS mw, registration_date, commissioning_date, planned_commissioning_date, state, district, operator_name FROM units WHERE ${w} ORDER BY capacity_kw DESC LIMIT 25`, 25);
      return { files: ["units.parquet"], data: { since: a.since, totals, largest }, caveats: ["Units of 100 kW and more, by the date they were registered; registrations can come weeks after commissioning, and planned units can be withdrawn."] };
    }
    case "project_economics": {
      const tech = str(a.technology, "technology");
      if (tech !== "wind" && tech !== "solar") throw new InputError("'technology' must be wind or solar.");
      const part = str(a.part, "part") ?? "all";
      if (!["rounds", "states", "merchant", "assumptions", "all"].includes(part)) throw new InputError("'part' must be rounds, states, merchant, assumptions or all.");
      const bd = a.bid_date;
      if (bd !== undefined && !isDate(bd)) throw new InputError("'bid_date' must be YYYY-MM-DD.");
      const d = readData("costs/profitability.json");
      const b = d[tech];
      // Only the EEG-then-merchant and EEG-then-PPA cases are published (other cases removed at the user's request).
      const DROP = new Set(["project_irr", "equity_irr", "npv", "max_capex", "project_irr_full", "project_irr_low_capex"]);
      const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([k]) => !DROP.has(k)));
      const data: Record<string, unknown> = { as_of: d.as_of, projects_modelled: b.projects.rows.length, skipped: b.skipped, overall: clean(b.overall) };
      if (part === "rounds" || part === "all") data.by_round = (bd ? b.by_round.filter((r: { bid_date: string }) => r.bid_date === bd) : b.by_round).map(clean);
      if (part === "states" || part === "all") data.by_state = b.by_state.map(clean);
      if (part === "merchant" || part === "all") { data.merchant_path = d.merchant; data.market_last_12m = d.market?.last_12m; }
      if (part === "assumptions" || part === "all") { data.assumptions = d.assumptions[tech]; data.notes = d.assumptions.notes; }
      return { files: ["costs/profitability.json"], data, caveats: ["Model estimates with stated assumptions, not company figures or a valuation; yields from a DWD-based model.", "Metrics are p25/median/p75 per group. *_merchant = main case EEG, then merchant (award as floor, upside kept, merchant after the EEG years); *_ppa = EEG, then PPA. npv_* discount each revenue stream at its hurdle (assumptions.hurdles: regulated for the award floor, contracted for PPA, merchant for market revenue); hurdle_* is the IRR the case must clear. project_irr_post_tax = main case after 30 % tax. implied_price (per technology): per round the market price at which the median winner earns its hurdle.", "Merchant path: Ariadne scenario (CC BY 4.0) × today's capture rates; a scenario, not a forecast. Equity IRR assumes the same debt share in every case."] };
    }

    case "competitor_pipeline": {
      const g = str(a.group, "group");
      const tech = str(a.technology, "technology");
      if (tech && !["wind_onshore", "solar"].includes(tech)) throw new InputError("'technology' must be wind_onshore or solar.");
      const top = num(a.top, "top", 1, 100) ?? 20;
      const d = readData("auctions/pipeline.json");
      type G = { group: string; mw: Record<string, Record<string, number>> };
      const tot = (x: G) => Object.values(x.mw).reduce((s, m) => s + (m.early ?? 0) + (m.permitted ?? 0) + (m.awarded ?? 0), 0);
      let groups = (d.groups as G[]).slice().sort((x, y) => tot(y) - tot(x));
      if (g) groups = groups.filter((x) => x.group.toLowerCase().includes(g.toLowerCase()));
      if (g && !groups.length) throw new InputError(`No group matching '${g}'.`);
      const f: string[] = d.recent.fields;
      let recent = (d.recent.rows as unknown[][]).map((r) => Object.fromEntries(f.map((k, i) => [k, r[i]])) as Record<string, unknown>);
      if (g) recent = recent.filter((r) => String(r.group ?? "").toLowerCase().includes(g.toLowerCase()));
      if (tech) recent = recent.filter((r) => r.technology === tech);
      return { files: ["auctions/pipeline.json"], data: { as_of: d.as_of, stages: d.stages, rules: d.rules, totals: d.totals, by_category: d.by_category, groups: groups.slice(0, top), new_permits_90d: recent.slice(0, 200) }, caveats: ["Stages from the register status and award links; projects registered by anonymous project companies may be missing from a group.", "Built = commissioned in the last 12 months."] };
    }

    case "repowering_targets": {
      const st = str(a.state, "state");
      const ot = str(a.owner_type, "owner_type");
      const top = num(a.top, "top", 1, 200) ?? 25;
      const d = readData("outlook/targets.json");
      const f: string[] = d.fields;
      let rows = (d.rows as unknown[][]).map((r) => Object.fromEntries(f.map((k, i) => [k, r[i]])) as Record<string, unknown>);
      if (st) { const sr = region(st, "state"); rows = rows.filter((r) => r.state === sr.name); }
      if (ot) rows = rows.filter((r) => String(r.owner_type ?? "").toLowerCase() === ot.toLowerCase());
      if (a.single_site === true) rows = rows.filter((r) => r.single_site === true);
      rows.sort((x, y) => Number(y.potential_mw ?? 0) - Number(x.potential_mw ?? 0));
      return { files: ["outlook/targets.json"], data: { as_of: d.as_of, assumptions: d.assumptions, totals: d.totals, by_owner_type: d.by_owner_type, matching: rows.length, rows: rows.slice(0, top) }, caveats: ["Seller signals are indications from the register, not confirmed sale intentions.", "Potential MW is a rough estimate for repowering on the same site."] };
    }

    case "transactions": {
      const part = str(a.part, "part") ?? "deals";
      if (!["deals", "prices", "strategies", "parks", "all"].includes(part)) throw new InputError("'part' must be deals, prices, strategies, parks or all.");
      const tech = str(a.technology, "technology");
      const co = str(a.company, "company")?.toLowerCase();
      const since = str(a.since, "since", 10);
      if (since && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(since)) throw new InputError("'since' must be YYYY, YYYY-MM or YYYY-MM-DD.");
      const d = readData("auctions/strategy.json");
      const data: Record<string, unknown> = { as_of: d.as_of };
      type D = { date: string; technology: string; seller: string | null; buyer: string };
      if (part === "deals" || part === "all") {
        data.deals = (d.public_deals.deals as D[]).filter((x) => (!tech || x.technology === tech) && (!since || x.date >= since) && (!co || `${x.seller ?? ""} ${x.buyer}`.toLowerCase().includes(co)));
        data.notes = d.public_deals.notes;
      }
      if (part === "prices" || part === "all") data.price_points = d.public_deals.price_points;
      if (part === "strategies" || part === "all") {
        const gs = d.strategies.groups as { group: string }[];
        data.groups = co ? gs.filter((g) => g.group.toLowerCase().includes(co)) : gs.slice(0, 40);
        data.buyers = d.strategies.buyers;
        data.deal_match_summary = d.deal_match_summary;
      }
      if (part === "parks" || part === "all") data.parks = d.parks;
      return { files: ["auctions/strategy.json"], data, caveats: ["Deals: a hand-checked selection of announced deals, not complete; MW as reported; prices only where published.", "Keep vs sell from the register understates sales: parks are usually sold as share deals that keep the project company and its address.", "Park = grid connection point (Lokation) of the awarded turbines."] };
    }

    case "energy_outlook": {
      const part = str(a.part, "part") ?? "all";
      if (!["supply", "demand", "all"].includes(part)) throw new InputError("'part' must be supply, demand or all.");
      const tech = str(a.technology, "technology");
      const data: Record<string, unknown> = {};
      const files: string[] = [];
      if (part !== "demand") {
        const s = readData("outlook/supply.json");
        const f = <T extends { technology: string }>(rows: T[]) => (tech ? rows.filter((r) => r.technology === tech) : rows);
        data.supply = { targets: f(s.targets), on_track: f(s.on_track), scenarios: f(s.scenarios), shares: s.shares, trend_2030_plus: f(s.trend as { technology: string; kind: string }[]).filter((t) => t.kind === "trend"), trend_rule: s.trend_rule };
        files.push("outlook/supply.json");
      }
      if (part !== "supply") {
        const d = readData("outlook/demand.json");
        data.demand = { history_totals: d.history_totals, history_by_sector: d.history, totals_benchmarks: d.totals, scenario_totals: d.scenario_totals, scenarios_by_sector: d.scenarios, drivers: d.drivers, adoption: d.adoption, goals: d.goals };
        files.push("outlook/demand.json");
      }
      return { files, data, caveats: ["Targets are law; scenarios and benchmarks are studies with different dates and assumptions, not forecasts by Wattlas. The trend is a straight line of the last three full years' net additions.", "TWh = energy per year; GW = capacity."] };
    }

    case "data_centres": {
      const part = str(a.part, "part") ?? "all";
      if (!["market", "projects", "siting", "economics", "all"].includes(part)) throw new InputError("'part' must be market, projects, siting, economics or all.");
      const st = str(a.state, "state");
      const top = num(a.top, "top", 1, 50) ?? 10;
      const sites = readData("datacentres/sites.json");
      const data: Record<string, unknown> = {};
      const files = ["datacentres/sites.json"];
      if (part === "market" || part === "all") data.market = { by_state: st ? sites.by_state.filter((r: { state: string }) => r.state.toLowerCase() === st.toLowerCase()) : sites.by_state, national: sites.national, totals: sites.totals };
      if (part === "projects" || part === "all") data.projects = sites.sites.filter((x: { confidence: string; state: string | null }) => x.confidence === "announced" && (!st || (x.state ?? "").toLowerCase() === st.toLowerCase()));
      if (part === "siting" || part === "all") {
        const si = readData("datacentres/siting.json");
        data.siting = { weights: si.weights, labels: si.labels, method: si.method, top_districts: si.districts.slice(0, top) };
        files.push("datacentres/siting.json");
      }
      if (part === "economics" || part === "all") {
        data.economics = readData("datacentres/economics.json");
        files.push("datacentres/economics.json");
      }
      return { files, data, caveats: ["State capacities are Bitkom/Borderstep estimates; project capacities are as announced; OpenStreetMap sites carry no capacity.", "Cost ranges are European benchmarks (KPMG, USD); the siting score is a first screen, not site advice."] };
    }
  }
  throw new InputError(`Unknown tool '${name}'.`);
}
