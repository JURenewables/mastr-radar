// Report series and themes (client-safe). Editions with file checks live in
// lib/reports.ts. A series is one report family (wind auctions, solar
// auctions, grid & data centres, transactions); each has a full report and,
// for the auction series, three topic reports. Project economics are a
// separate series.
export type SeriesId = "wind" | "solar" | "grid" | "transactions" | "france" | "france-wind" | "france-solar" | "economics";
export type ThemeId = "full" | "market" | "economics" | "players" | "execution";

export interface Theme {
  id: ThemeId;
  title: string;
  coverTitle: string;
  text: string;
  chapters: number[]; // chapters of the full report included
  icon: string;
}

export type CountryId = "de" | "fr";
export const COUNTRY_LABEL: Record<CountryId, { name: string; flag: string }> = { de: { name: "Germany", flag: "🇩🇪" }, fr: { name: "France", flag: "🇫🇷" } };

export interface Series {
  id: SeriesId;
  country: CountryId;
  title: string; // series name, e.g. "Onshore wind auctions"
  kicker: string; // cover kicker
  text: string;
  icon: string;
  themes: Theme[];
}

const WIND_THEMES: Theme[] = [
  { id: "full", title: "Onshore wind auction report", coverTitle: "The wind auction, decoded.", text: "Everything in one report: market and prices, sites and merit order, winners and deals, execution, technology and outlook. Project economics have their own report.", chapters: [1, 2, 4, 5, 6, 7], icon: "wind" },
  { id: "market", title: "Market, prices and sites", coverTitle: "Prices, competition and sites.", text: "The 2030 gap, award prices and competition, merit order by site quality, wind yield and correction factor, win rates and geography.", chapters: [1, 2], icon: "chart" },
  { id: "players", title: "Players, strategies and deals", coverTitle: "Who wins, who sells, who buys.", text: "Winners and owner mix, concentration and momentum, player benchmark, keep vs sell, scaling, transactions and price ranges.", chapters: [4, 7], icon: "players" },
  { id: "execution", title: "Execution, technology and outlook", coverTitle: "From award to turbine.", text: "Permit timing and registration waves, time to build by year, company and maker, build-out risk, bid splitting, grid connection, parks built from several bids, turbines, OEM strategy, the service fleet and the pipeline ahead.", chapters: [5, 6, 7], icon: "repower" },
];

const SOLAR_THEMES: Theme[] = [
  { id: "full", title: "Solar auction report", coverTitle: "The solar auction, decoded.", text: "Everything in one report: target and prices, competition and innovation rounds, sites and design, winners and deals, build-out and outlook. Project economics have their own report.", chapters: [1, 2, 4, 5], icon: "solar" },
  { id: "market", title: "Market, prices and sites", coverTitle: "Prices, competition and sites.", text: "The 2030 gap, award prices and oversubscription, innovation rounds with storage, where the parks go, solar yield, design and grid level.", chapters: [1, 2], icon: "chart" },
  { id: "players", title: "Players, strategies and deals", coverTitle: "Who wins, who sells, who buys.", text: "Winners and owner mix, momentum, portfolios built from several bids, wind players moving into solar, solar transactions and prices.", chapters: [4], icon: "players" },
  { id: "execution", title: "Build-out and outlook", coverTitle: "From award to grid.", text: "Time to registration, awards built and unbuilt, insolvency exposure, and the next bid dates.", chapters: [5], icon: "repower" },
];

// Project economics (IRR, capex, opex, market value) are their own report,
// not part of the auction reports (simplification, Dec 2026).
const ECON_WIND: Theme = { id: "economics", title: "Project economics", coverTitle: "What awarded projects earn.", text: "How the IRR is built, returns against the hurdle by round, sensitivities, capture prices, the market price path, hurdle benchmark, break-even market price and returns by state.", chapters: [3], icon: "costs" };
const ECON_SOLAR: Theme = { id: "economics", title: "Project economics", coverTitle: "What awarded parks earn.", text: "Returns by round against the hurdle, capex vs break-even, the falling capture rate, sensitivities and what bidders price in.", chapters: [3], icon: "costs" };

export const SERIES: Series[] = [
  { id: "wind", country: "de", title: "Onshore wind auctions", kicker: "Onshore wind · Germany", text: "Every onshore wind round since 2019: prices, sites, winners, deals, execution and turbines.", icon: "wind", themes: WIND_THEMES },
  { id: "solar", country: "de", title: "Solar auctions", kicker: "Solar · Germany", text: "Ground-mounted solar and innovation rounds since 2019: prices, sites, winners, deals and build-out.", icon: "solar", themes: SOLAR_THEMES },
  { id: "grid", country: "de", title: "Grid and data centres", kicker: "Grid · data centres · Germany", text: "Where capacity connects, what congestion costs, flows with the neighbours, large new consumers and where data centres can go.", icon: "grid", themes: [{ id: "full", title: "Grid and data centres report", coverTitle: "Power meets demand.", text: "Grid operators and voltage levels, redispatch and curtailment, cross-border flows, large consumers, data-centre capacity, siting, costs and permits, and battery deals.", chapters: [1, 2, 3, 4, 5], icon: "grid" }] },
  { id: "economics", country: "de", title: "Project economics", kicker: "Returns · Germany", text: "What awarded wind and solar projects earn: IRR against the hurdle, capex, opex, market value and sensitivities. Model estimates, not company figures.", icon: "costs", themes: [{ id: "full", title: "Project economics report", coverTitle: "What awarded projects earn.", text: "Onshore wind and solar: how the IRR is built, returns against the hurdle by round, capex and break-even, capture prices, the market price path and sensitivities.", chapters: [3], icon: "costs" }] },
  { id: "transactions", country: "de", title: "Transactions", kicker: "Deals · Germany", text: "Who buys, who sells and at what price: German wind, solar and storage deals, entries and exits, and developer strategies.", icon: "tag", themes: [{ id: "full", title: "Transactions report", coverTitle: "Who buys, who sells.", text: "Deal flow by buyer and seller type, technology and stage, entries and exits, European moves, disclosed prices per MW, keep vs sell strategies and the full deal list.", chapters: [1, 2, 3, 4], icon: "tag" }] },
  { id: "france", country: "fr", title: "Market report", kicker: "Solar · wind · batteries · France", text: "France from the national register: build-out against PPE2, where the parks are, sizes, yields, capture prices and the newest large sites.", icon: "map", themes: [{ id: "full", title: "France market report", coverTitle: "France, site by site.", text: "Build-out by technology and year against the PPE2 targets, departments and regions, site sizes and grid levels, real capacity factors, capture prices, the newest large sites, and what the French data cannot show yet.", chapters: [1, 2, 3, 4], icon: "map" }] },
  { id: "france-wind", country: "fr", title: "Wind tenders", kicker: "Onshore wind tenders · France", text: "Every CRE PPE2 onshore wind round: bids and awards, prices and the CfD, park and turbine size, makers, parent companies, community commitments and what is built.", icon: "wind", themes: [{ id: "full", title: "France onshore wind tender report", coverTitle: "The French wind tender, decoded.", text: "Rounds and competition, award prices and the two-sided CfD, parks and turbines, makers, parent companies (CRE) and groups, community commitments, award to grid.", chapters: [1, 2, 3, 4, 5], icon: "wind" }] },
  { id: "france-solar", country: "fr", title: "Solar tenders", kicker: "Solar tenders · France", text: "Every CRE PPE2 ground-mounted, rooftop and technology-neutral round: bids and awards, prices and the CfD, land type, project size, parent companies, commitments and what is built.", icon: "solar", themes: [{ id: "full", title: "France solar tender report", coverTitle: "The French solar tenders, decoded.", text: "Rounds and competition, award prices and the CfD, land type (cas 1–3), project size and the reserved small volume, neutral rounds, parent companies (CRE) and groups, community commitments, award to grid.", chapters: [1, 2, 3, 4, 5], icon: "solar" }] },
];

/** Kept for the wind report: its themes. */
export const THEMES = WIND_THEMES;

/** Exhibits that belong to one wind theme only although their chapter is shared. */
export const THEME_KEYS: Partial<Record<ThemeId, { only?: string[]; without?: string[] }>> = {
  players: { only: ["winners", "mix", "concentration", "momentum", "benchmark", "sellhold", "scaling", "financing", "deals", "prices"] },
  execution: { without: ["deals", "prices"] },
};

export interface Edition {
  id: string;
  label: string;
  frozen: boolean;
  base: string; // data base path for fetches
  asOf?: string;
  note: string;
}

export function series(id: string): Series | undefined {
  return SERIES.find((s) => s.id === id);
}

export function theme(id: string, seriesId: SeriesId = "wind"): Theme | undefined {
  if (id === "economics" && (seriesId === "wind" || seriesId === "solar")) return seriesId === "wind" ? ECON_WIND : ECON_SOLAR;
  return series(seriesId)?.themes.find((t) => t.id === id);
}

/** Display name of a report: the full report or "<series>: <topic>". */
export function reportName(s: Series, t: Theme) {
  return t.id === "full" ? t.title : `${s.title}: ${t.title}`;
}

/** Which report fits a site page (for the "see the report" link). */
export const PAGE_REPORT: Record<string, { series: SeriesId; theme: ThemeId }> = {
  "/monitor": { series: "wind", theme: "market" },
  "/wind": { series: "wind", theme: "market" },
  "/solar": { series: "solar", theme: "market" },
  "/profitability": { series: "economics", theme: "full" },
  "/costs/wind": { series: "economics", theme: "full" },
  "/costs/solar": { series: "economics", theme: "full" },
  "/players": { series: "wind", theme: "players" },
  "/transactions": { series: "transactions", theme: "full" },
  "/repowering": { series: "wind", theme: "execution" },
  "/outlook": { series: "wind", theme: "execution" },
  "/grid": { series: "grid", theme: "full" },
  "/datacentres": { series: "grid", theme: "full" },
  "/hubs": { series: "grid", theme: "full" },
  "/fr": { series: "france", theme: "full" },
  "/fr/solar": { series: "france-solar", theme: "full" },
  "/fr/wind": { series: "france-wind", theme: "full" },
  "/fr/tenders": { series: "france-solar", theme: "full" },
  "/fr/players": { series: "france-wind", theme: "full" },
  "/fr/economics": { series: "france-wind", theme: "full" },
  "/fr/pipeline": { series: "france-wind", theme: "full" },
};
