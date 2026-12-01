// Report themes (client-safe). Editions with file checks live in lib/reports.ts.
export type ThemeId = "full" | "market" | "economics" | "players" | "execution";

export interface Theme {
  id: ThemeId;
  title: string;
  coverTitle: string;
  text: string;
  chapters: number[]; // chapters of the full report included
  icon: string;
}

export const THEMES: Theme[] = [
  { id: "full", title: "Onshore wind auction report", coverTitle: "The wind auction, decoded.", text: "Everything in one report: market and prices, sites and merit order, project economics, winners and deals, execution, technology and outlook.", chapters: [1, 2, 3, 4, 5, 6, 7], icon: "wind" },
  { id: "market", title: "Market, prices and sites", coverTitle: "Prices, competition and sites.", text: "The 2030 gap, award prices and competition, merit order by site quality, wind yield and correction factor, win rates and geography.", chapters: [1, 2], icon: "chart" },
  { id: "economics", title: "Project economics", coverTitle: "What awarded projects earn.", text: "How the IRR is built, returns by round, capex vs affordable capex, sensitivities, EEG then merchant, hurdle benchmark and what bidders price in.", chapters: [3], icon: "costs" },
  { id: "players", title: "Players, strategies and deals", coverTitle: "Who wins, who sells, who buys.", text: "Winners and owner mix, concentration and momentum, player benchmark, keep vs sell, scaling, transactions and price ranges.", chapters: [4, 7], icon: "players" },
  { id: "execution", title: "Execution, technology and outlook", coverTitle: "From award to turbine.", text: "Speed to operation and build-out risk, permits, grid connection, parks built from several bids, turbines and OEM strategy, and the pipeline ahead.", chapters: [5, 6, 7], icon: "repower" },
];

/** Exhibits that belong to one theme only although their chapter is shared. */
export const THEME_KEYS: Partial<Record<ThemeId, { only?: string[]; without?: string[] }>> = {
  players: { only: ["winners", "mix", "concentration", "momentum", "benchmark", "speed", "risk", "sellhold", "scaling", "deals", "prices"] },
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

export function theme(id: string): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}

/** Which themed report fits a site page (for the "see the report" link). */
export const PAGE_THEME: Record<string, ThemeId> = {
  "/monitor": "market",
  "/wind": "market",
  "/profitability": "economics",
  "/costs/wind": "economics",
  "/costs/solar": "economics",
  "/players": "players",
  "/transactions": "players",
  "/repowering": "execution",
  "/outlook": "execution",
  "/grid": "execution",
};
