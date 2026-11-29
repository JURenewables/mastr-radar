// Eval set (WP83/WP115): questions people ask, with the answer computed straight
// from the published files (independent of the MCP tools), the tool call that
// should answer it, and the section of the site where the analysis lives.
/* eslint-disable @typescript-eslint/no-explicit-any -- reads loosely typed JSON */
import { readFileSync } from "node:fs";
import path from "node:path";

const DATA = path.join(process.cwd(), "public", "data");
const j = (f: string): any => JSON.parse(readFileSync(path.join(DATA, ...f.split("/")), "utf8"));

export interface EvalCase {
  id: string;
  question: string;
  /** Where the answer lives on the site (path, optionally with #section). */
  link: string;
  tool: string;
  args: Record<string, unknown>;
  /** Pull the answer out of the tool's structuredContent.data. */
  got: (data: any) => number | string;
  /** The answer, computed directly from the files. */
  truth: () => number | string;
  unit: string;
  /** Relative tolerance for numbers (default 2 %). */
  tol?: number;
}

const ot = (t: string) => j("outlook/supply.json").on_track.find((x: any) => x.technology === t);
const kpi = (t: string) => j("kpis.json").find((x: any) => x.technology === t);
const latestSolar = () => j("auctions/solar.json").rounds.filter((r: any) => r.programme === "solar").sort((a: any, b: any) => (a.bid_date < b.bid_date ? -1 : 1)).at(-1);
const state = (s: string) => j("datacentres/sites.json").by_state.find((r: any) => r.state === s);
const nat = (m: string, y: number) => j("datacentres/sites.json").national.find((x: any) => x.metric === m && x.year === y).value;
const adopt = (i: string, k: string) => j("outlook/demand.json").adoption.find((x: any) => x.indicator === i && x.key === k).value;

export const CASES: EvalCase[] = [
  { id: "won-installed", question: "How much onshore wind capacity did Germany have at the end of last year?", link: "/outlook", tool: "energy_outlook", args: { part: "supply", technology: "wind_onshore" }, got: (d) => d.supply.on_track[0].installed_gw, truth: () => ot("wind_onshore").installed_gw, unit: "GW" },
  { id: "won-needed", question: "How many GW of onshore wind per year does Germany need to build to reach its 2030 target?", link: "/outlook", tool: "energy_outlook", args: { part: "supply", technology: "wind_onshore" }, got: (d) => d.supply.on_track[0].needed_gw_per_year, truth: () => ot("wind_onshore").needed_gw_per_year, unit: "GW/yr" },
  { id: "solar-target", question: "What is Germany's solar target for 2030 in law?", link: "/outlook", tool: "energy_outlook", args: { part: "supply", technology: "solar" }, got: (d) => d.supply.targets.find((t: any) => t.year === 2030).gw, truth: () => j("outlook/supply.json").targets.find((t: any) => t.technology === "solar" && t.year === 2030).gw, unit: "GW" },
  { id: "solar-trend", question: "How much solar has Germany been adding per year on trend, compared with what the 2030 target needs?", link: "/outlook", tool: "energy_outlook", args: { part: "supply", technology: "solar" }, got: (d) => d.supply.on_track[0].trend_gw_per_year, truth: () => ot("solar").trend_gw_per_year, unit: "GW/yr" },
  { id: "off-target", question: "What is the offshore wind target for 2030?", link: "/outlook", tool: "energy_outlook", args: { part: "supply", technology: "wind_offshore" }, got: (d) => d.supply.targets.find((t: any) => t.year === 2030).gw, truth: () => 30, unit: "GW" },
  { id: "nep-solar-2045", question: "How much solar capacity does grid-plan scenario NEP B assume for 2045?", link: "/outlook", tool: "energy_outlook", args: { part: "supply", technology: "solar" }, got: (d) => d.supply.scenarios.find((s: any) => s.scenario === "NEP B" && s.year === 2045).gw, truth: () => j("outlook/supply.json").scenarios.find((s: any) => s.technology === "solar" && s.scenario === "NEP B" && s.year === 2045).gw, unit: "GW" },
  { id: "gross-2024", question: "What was Germany's gross electricity consumption in 2024?", link: "/outlook", tool: "energy_outlook", args: { part: "demand" }, got: (d) => d.demand.history_totals.find((x: any) => x.year === 2024).gross_twh, truth: () => j("outlook/demand.json").history_totals.find((x: any) => x.year === 2024).gross_twh, unit: "TWh" },
  { id: "industry-2024", question: "How much electricity did German industry use in 2024?", link: "/outlook", tool: "energy_outlook", args: { part: "demand" }, got: (d) => d.demand.history_by_sector.find((x: any) => x.year === 2024 && x.sector === "industry").twh, truth: () => j("outlook/demand.json").history.find((x: any) => x.year === 2024 && x.sector === "industry").twh, unit: "TWh" },
  { id: "dc-2037-c", question: "How much electricity will data centres need in 2037 in grid-plan scenario C?", link: "/outlook", tool: "energy_outlook", args: { part: "demand" }, got: (d) => d.demand.scenarios_by_sector.find((x: any) => x.scenario === "NEP C" && x.year === 2037 && x.subsector === "data_centres").twh, truth: () => j("outlook/demand.json").scenarios.find((x: any) => x.scenario === "NEP C" && x.year === 2037 && x.subsector === "data_centres").twh, unit: "TWh" },
  { id: "bev-2026", question: "How many battery-electric cars were registered in Germany on 1 January 2026?", link: "/outlook", tool: "energy_outlook", args: { part: "demand" }, got: (d) => d.demand.adoption.find((x: any) => x.indicator === "bev_stock" && x.key === "2026").value / 1e6, truth: () => adopt("bev_stock", "2026") / 1e6, unit: "million" },
  { id: "hp-2025", question: "How many heat pumps were sold in Germany in 2025?", link: "/outlook", tool: "energy_outlook", args: { part: "demand" }, got: (d) => d.demand.adoption.find((x: any) => x.indicator === "heat_pump_sales" && x.key === "2025").value / 1000, truth: () => adopt("heat_pump_sales", "2025") / 1000, unit: "thousand" },
  { id: "district-heat", question: "What share of German homes is heated with district heating?", link: "/outlook", tool: "energy_outlook", args: { part: "demand" }, got: (d) => d.demand.adoption.find((x: any) => x.indicator === "heating_share_2025" && x.key === "district_heat").value, truth: () => adopt("heating_share_2025", "district_heat"), unit: "%" },
  { id: "dc-hesse", question: "How much data-centre IT capacity is operating in Hesse?", link: "/datacentres", tool: "data_centres", args: { part: "market", state: "Hessen" }, got: (d) => d.market.by_state[0].mw_2026, truth: () => state("Hessen").mw_2026, unit: "MW" },
  { id: "dc-bb-build", question: "How much data-centre capacity is under construction in Brandenburg?", link: "/datacentres", tool: "data_centres", args: { part: "market", state: "Brandenburg" }, got: (d) => d.market.by_state[0].construction_mw, truth: () => state("Brandenburg").construction_mw, unit: "MW" },
  { id: "dc-power", question: "How much electricity do German data centres use per year?", link: "/datacentres", tool: "data_centres", args: { part: "market" }, got: (d) => d.market.national.find((x: any) => x.metric === "electricity_twh" && x.year === 2026).value, truth: () => nat("electricity_twh", 2026), unit: "TWh" },
  { id: "dc-microsoft", question: "How big is Microsoft's data-centre project in the Rhenish mining area?", link: "/datacentres", tool: "data_centres", args: { part: "projects" }, got: (d) => d.projects.find((x: any) => x.operator === "Microsoft").it_mw, truth: () => j("datacentres/sites.json").sites.find((x: any) => x.operator === "Microsoft" && x.confidence === "announced").it_mw, unit: "MW" },
  { id: "dc-top-district", question: "Which German district scores best for a new data centre?", link: "/datacentres", tool: "data_centres", args: { part: "siting", top: 1 }, got: (d) => d.siting.top_districts[0].name, truth: () => j("datacentres/siting.json").districts[0].name, unit: "" },
  { id: "wind-avg", question: "What was the average award price in the latest onshore wind auction?", link: "/wind", tool: "auction_round", args: { technology: "wind" }, got: (d) => d.avg_ct, truth: () => j("auctions/onshore.json").rounds.at(-1).avg_ct, unit: "ct/kWh" },
  { id: "wind-awarded", question: "How much capacity was awarded in the latest onshore wind auction round?", link: "/wind", tool: "auction_round", args: { technology: "wind" }, got: (d) => d.awarded_kw / 1000, truth: () => j("auctions/onshore.json").rounds.at(-1).awarded_kw / 1000, unit: "MW" },
  { id: "wind-ceiling", question: "What was the ceiling price in the latest onshore wind auction?", link: "/wind", tool: "auction_round", args: { technology: "wind" }, got: (d) => d.ceiling_ct, truth: () => j("auctions/onshore.json").rounds.at(-1).ceiling_ct, unit: "ct/kWh" },
  { id: "uka-total", question: "How much onshore wind capacity has UKA won in German auctions in total?", link: "/wind", tool: "auction_winners", args: { technology: "wind", group: "UKA", limit: 1 }, got: (d) => d.total.mw, truth: () => Math.round(j("auctions/awards.json").awards.filter((a: any) => /uka/i.test(a.group ?? "") || /uka/i.test(a.bidder ?? "")).reduce((s: number, a: any) => s + a.kw, 0) / 100) / 10, unit: "MW" },
  { id: "solar-avg", question: "What was the average award price in the latest ground-mounted solar auction?", link: "/solar", tool: "auction_round", args: { technology: "solar" }, got: (d) => d.avg_ct, truth: () => latestSolar().avg_ct, unit: "ct/kWh" },
  { id: "solar-installed", question: "How much solar capacity is installed in Germany?", link: "/monitor", tool: "get_kpis", args: {}, got: (d) => d.kpis.find((x: any) => x.technology === "solar").installed_capacity_kw / 1e6, truth: () => kpi("solar").installed_capacity_kw / 1e6, unit: "GW" },
  { id: "won-ytd", question: "How much onshore wind capacity went online in Germany this year so far?", link: "/monitor", tool: "get_kpis", args: {}, got: (d) => d.kpis.find((x: any) => x.technology === "wind_onshore").added_capacity_kw_ytd / 1e6, truth: () => kpi("wind_onshore").added_capacity_kw_ytd / 1e6, unit: "GW" },
];

/** Does a free-text answer contain the expected value? Numbers within tolerance,
 * allowing for a unit shift of 1,000 (MW vs GW); text by case-insensitive match. */
export function answerMatches(text: string, truth: number | string, tol = 0.02): boolean {
  if (typeof truth === "string") return text.toLowerCase().includes(truth.toLowerCase());
  const nums = [...text.replace(/(\d),(\d{3})/g, "$1$2").matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(b) * tol, 0.051);
  return nums.some((n) => close(n, truth) || close(n, truth * 1000) || close(n, truth / 1000));
}
