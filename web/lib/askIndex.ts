// Where each analysis lives, with words people use for it. Used by the Ask box to
// point to the right section without a model, and as context for Claude.
export interface AskEntry {
  href: string;
  title: string;
  keywords: string[];
}

export const ASK_INDEX: AskEntry[] = [
  { href: "/outlook#buildout", title: "Build-out against the 2030 targets", keywords: ["target", "2030", "on track", "eeg", "scenario", "nep", "iea", "irena", "agora", "forecast", "projection", "2045", "trend", "ziel"] },
  { href: "/outlook#demand", title: "Electricity demand by sector to 2045", keywords: ["demand", "consumption", "verbrauch", "twh", "sector", "industry", "households", "2037", "2045", "grow"] },
  { href: "/outlook#drivers", title: "New loads: heat pumps, EVs, hydrogen, data centres", keywords: ["heat pump", "ev", "electric car", "truck", "electrolysis", "hydrogen", "data centre demand", "new load"] },
  { href: "/outlook#electrification", title: "Electric cars, heat pumps and heating today", keywords: ["electric car", "ev", "bev", "kba", "heat pump", "district heating", "fernwärme", "heating", "gas heating"] },
  { href: "/outlook#industry", title: "How industry uses electricity", keywords: ["industry", "steel", "chemical", "process heat", "industrie", "branch"] },
  { href: "/datacentres#where", title: "Where data centres are and are planned", keywords: ["data centre", "data center", "rechenzentrum", "frankfurt", "hyperscaler", "microsoft", "aws", "nvidia", "ai", "brandenburg"] },
  { href: "/datacentres#siting", title: "Where new data centres fit", keywords: ["data centre location", "siting", "where to build", "site selection", "water", "fibre", "fiber", "de-cix"] },
  { href: "/datacentres#needs", title: "What a data centre needs and costs", keywords: ["data centre cost", "capex", "opex", "pue", "water", "per mw", "investment"] },
  { href: "/datacentres#permits", title: "Data-centre permits and workforce", keywords: ["permit", "genehmigung", "bimschg", "enefg", "workforce", "jobs", "staff"] },
  { href: "/monitor", title: "Energy transition monitor: build-out on a map", keywords: ["map", "build-out", "capacity", "installed", "gw", "solar", "wind", "battery", "state", "district", "this year"] },
  { href: "/wind#price", title: "Onshore wind auction prices", keywords: ["award price", "auction price", "ct/kwh", "zuschlag", "bid", "wind auction", "ausschreibung"] },
  { href: "/wind#winners", title: "Who wins onshore wind auctions", keywords: ["winner", "who wins", "developer", "company", "uka", "wpd", "rwe", "enbw", "juwi", "alterric"] },
  { href: "/wind#colocation", title: "Wind with batteries and solar", keywords: ["co-location", "colocation", "battery next to wind", "hybrid", "wind and solar", "grid connection"] },
  { href: "/solar#solar-prices", title: "Solar auction prices and winners", keywords: ["solar auction", "pv auction", "ground-mounted", "freiflächen", "solar price"] },
  { href: "/solar#rooftops", title: "Rooftop and balcony solar", keywords: ["rooftop", "balcony", "balkonkraftwerk", "home solar"] },
  { href: "/profitability", title: "Profitability of awarded wind and solar projects", keywords: ["irr", "return", "profitability", "npv", "rendite", "earn"] },
  { href: "/costs/wind#capex", title: "What an onshore wind farm costs", keywords: ["wind cost", "capex", "opex", "turbine price", "lcoe", "windguard"] },
  { href: "/costs/solar#capex", title: "What a solar park costs", keywords: ["solar cost", "pv cost", "€/kwp", "module price"] },
  { href: "/players#champions", title: "Champions of the energy transition", keywords: ["champion", "best developer", "ranking", "leader", "players", "lean", "employees", "staff"] },
  { href: "/players#lean", title: "Lean vs heavy: MW per employee", keywords: ["lean", "heavy", "employees", "mw per employee", "staff", "utility"] },
  { href: "/grid#redispatch", title: "Redispatch and curtailment", keywords: ["redispatch", "curtailment", "abregelung", "bottleneck", "congestion", "tso", "tennet"] },
  { href: "/grid#flows", title: "Cross-border electricity flows", keywords: ["import", "export", "cross-border", "flow", "neighbour"] },
  { href: "/hubs#hubs", title: "Multi-asset hubs", keywords: ["hub", "hydrogen", "electrolyser", "gas plant", "multi-asset"] },
  { href: "/hubs#siting", title: "Where hubs fit: siting score", keywords: ["hub siting", "hydrogen network", "kernnetz", "gas pipeline"] },
  { href: "/repowering#repowering", title: "Repowering the ageing wind fleet", keywords: ["repowering", "old turbines", "ageing", "end of subsidy", "post-eeg"] },
  { href: "/explore", title: "Explorer: filter all 9.6 million units", keywords: ["filter", "explore", "table", "download", "csv", "commissioning", "went online", "unit"] },
  { href: "/built", title: "How Wattlas was built with Claude Code", keywords: ["how built", "built", "claude code", "process", "evals", "eval", "made", "behind"] },
  { href: "/connect", title: "Connect your AI (MCP server)", keywords: ["mcp", "claude", "api", "agent", "connect"] },
];

export function matchAsk(q: string, n = 3): AskEntry[] {
  const t = q.toLowerCase().replace(/-/g, " ");
  const words = t.split(/[^a-zäöüß0-9]+/).filter((w) => w.length > 3);
  return ASK_INDEX.map((e) => {
    let s = 0;
    for (const k of e.keywords) {
      if (t.includes(k)) s += k.includes(" ") ? 3 : 2;
      else if (!k.includes(" ") && words.some((w) => k.startsWith(w) || w.startsWith(k))) s += 1;
    }
    for (const w of words) if (e.title.toLowerCase().includes(w)) s += 1;
    return { e, s };
  })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.e);
}
