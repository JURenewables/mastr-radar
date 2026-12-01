// Datasheets: CSV tables built in the browser from the published explorer
// files. Each sheet names its source file; the CSV carries the licence line.

export type Json = Record<string, unknown>;
export type Rows = { header: string[]; rows: unknown[][] };

export interface Sheet {
  id: string;
  title: string;
  text: string;
  file: string;
  build: (d: Json) => Rows;
}

const pick = (objs: Json[], cols: string[]): Rows => ({ header: cols, rows: objs.map((o) => cols.map((c) => o[c])) });
const table = (d: Json): Rows => ({ header: d.fields as string[], rows: d.rows as unknown[][] });

export const SHEETS: Sheet[] = [
  {
    id: "wind-awards",
    title: "Onshore wind awards, all rounds since 2019",
    text: "One row per award: round, bidder (companies), group, owner type, MW, state, turbines, maker, model, hub height, rotor, estimated full-load hours, site quality, correction factor.",
    file: "auctions/awards.json",
    build: (d) => pick(d.awards as Json[], ["round", "bid_date", "award_no", "bidder", "group", "attribution", "category", "kw", "state", "turbines", "turbines_in_mastr", "turbines_operating", "maker", "model", "hub_height_m", "rotor_diameter_m", "wind_ms", "full_load_hours", "quality_pct", "correction_factor", "received_ct_est", "months_to_operation", "lat", "lon"]),
  },
  {
    id: "wind-rounds",
    title: "Onshore wind rounds: volumes and prices",
    text: "One row per round: bid date, volume, awarded MW and awards, lowest, average and highest award, price cap, estimated full-load hours, site quality, correction factor and received value.",
    file: "auctions/onshore.json",
    build: (d) => pick(d.rounds as Json[], ["id", "bid_date", "published", "volume_kw", "awarded_kw", "awards", "min_ct", "avg_ct", "max_ct", "ceiling_ct", "turbines", "full_load_hours_avg", "quality_pct_avg", "correction_factor_avg", "received_ct_est"]),
  },
  {
    id: "wind-winners",
    title: "Onshore wind winners: company profiles",
    text: "One row per company group: awarded MW per year since 2019, awards, rounds won, median award size, states, turbine makers, site quality, realised share.",
    file: "auctions/onshore.json",
    build: (d) => {
      const ps = d.company_profiles as Json[];
      const years = ((d.race as Json).years as string[]) ?? [];
      return {
        header: ["group", "category", ...years.map((y) => `mw_${y}`), "awards", "rounds", "first_bid", "last_bid", "median_award_mw", "states", "top_maker", "full_load_hours_avg", "quality_pct_avg", "realised_share"],
        rows: ps.map((p) => {
          const kw = p.kw_by_year as number[];
          const makers = Object.entries((p.kw_by_maker as Record<string, number>) ?? {}).sort((a, b) => b[1] - a[1]);
          return [p.group, p.category, ...years.map((_, i) => Math.round((kw[i] ?? 0) / 100) / 10), p.awards, p.rounds, p.first_bid, p.last_bid, p.median_award_mw, p.states, makers[0]?.[0] ?? "", p.full_load_hours_avg, p.quality_pct_avg, p.realised_share];
        }),
      };
    },
  },
  {
    id: "solar-awards",
    title: "Solar and innovation awards",
    text: "One row per award since 2019: programme, round, bidder (companies), group, MW, state, district, units in MaStR, trackers, east-west, batteries on site, radiation and specific yield.",
    file: "auctions/solar_awards.json",
    build: (d) => pick(d.awards as Json[], ["programme", "round", "bid_date", "award_no", "bidder", "group", "category", "kw", "state", "district", "units_in_mastr", "kw_in_mastr", "kw_operating", "months_to_operation", "tracker_share", "east_west_share", "co_located", "radiation_kwh_m2", "specific_yield_kwh_kwp"]),
  },
  {
    id: "pipeline-groups",
    title: "Competitor pipeline by group",
    text: "One row per company group and technology: MW registered, permitted, awarded and built in the last 12 months, and pipeline MW by planned commissioning year.",
    file: "auctions/pipeline.json",
    build: (d) => {
      const groups = d.groups as Json[];
      const techs = d.techs as string[];
      const stages = d.stages as string[];
      const years = Object.keys((groups[0]?.planned_year_mw as Json) ?? {});
      return {
        header: ["group", "category", ...techs.flatMap((t) => stages.map((s) => `${t}_${s}_mw`)), ...years.map((y) => `planned_${y}_mw`), "new_permits_90d_mw", "top_states"],
        rows: groups.map((g) => [g.group, g.category, ...techs.flatMap((t) => stages.map((s) => ((g.mw as Json)[t] as Json)[s])), ...years.map((y) => (g.planned_year_mw as Json)[y]), g.recent_permits_mw, Object.keys(g.top_states as Json).join("; ")]),
      };
    },
  },
  {
    id: "new-permits",
    title: "New permits, last 90 days",
    text: "One row per operator and park: date the permit was registered, technology, group, company, park, district, state, units, MW, stage, planned year.",
    file: "auctions/pipeline.json",
    build: (d) => table(d.recent as Json),
  },
  {
    id: "transactions",
    title: "German wind, solar and storage transactions",
    text: "One row per announced deal since 2023: date, technology, stage, MW, seller, buyer, their type, price if published, note and source link.",
    file: "auctions/strategy.json",
    build: (d) => pick((d.public_deals as Json).deals as Json[], ["date", "technology", "stage", "mw", "seller", "seller_type", "buyer", "buyer_type", "price", "scope", "flow", "status", "note", "source", "source_url"]),
  },
  {
    id: "group-strategies",
    title: "Developer and IPP strategies",
    text: "One row per company group: awards, MW, main turbine maker and model with shares, share of operating awarded parks kept, sold or unclear, public sales and buys, label.",
    file: "auctions/strategy.json",
    build: (d) => pick((d.strategies as Json).groups as Json[], ["group", "category", "awards", "mw", "rounds", "median_award_mw", "top_maker", "top_maker_share", "top_model", "top_model_share", "models", "multi_park_share", "operating_awards", "held_share", "sold_share", "unclear_share", "public_sales", "public_buys", "model"]),
  },
  {
    id: "repowering-targets",
    title: "Repowering targets",
    text: "One row per owner company and district with onshore turbines of 1 MW or more aged 15+ years: owner type, single park, EEG end, model, wind, planned turbines nearby, potential.",
    file: "outlook/targets.json",
    build: table,
  },
];

export function csvCell(v: unknown): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}


export function licenceLine(title: string, version: string): string {
  return `# ${title}. Source: Marktstammdatenregister and Bundesnetzagentur auction results, © Bundesnetzagentur, DL-DE-BY-2.0 (https://www.govdata.de/dl-de/by-2-0); deals from the linked public sources. Data as of ${version}, processed by Wattlas.`;
}

export function downloadCsv(name: string, title: string, version: string, header: string[], rows: unknown[][]) {
  const lines = [licenceLine(title, version), header.join(","), ...rows.map((r) => r.map(csvCell).join(","))];
  const blob = new Blob(["\ufeff" + lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
