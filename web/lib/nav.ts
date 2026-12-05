// Site index: one place for the header menu, the landing page and the sitemap.
export const BRAND = {
  name: "Wattlas",
  tagline: "The atlas of Germany's energy transition",
  description:
    "Renewables, auctions, costs, grid and markets in Germany, from official registers and open data. Updated daily, with sources and method on every chart.",
};

export interface NavItem {
  href: string;
  title: string;
  text: string;
}
export interface NavGroup {
  id: string;
  title: string;
  question: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    id: "buildout",
    title: "Build-out",
    question: "What is being built, where, and how fast?",
    items: [
      { href: "/monitor", title: "Energy transition", text: "37 years of build-out on a map, the 2030 targets, this year so far and a day of generation." },
      { href: "/wind", title: "Wind & auctions", text: "Who wins onshore wind auctions and at what price, where projects go, turbines and co-location." },
      { href: "/solar", title: "Solar & auctions", text: "Ground-mounted solar auctions, winners, batteries on site, yield, rooftops and balconies." },
      { href: "/outlook", title: "Energy outlook", text: "Targets, scenarios and our trend to 2045; electricity demand by sector: heat pumps, EVs, industry, data centres." },
      { href: "/fr", title: "France", text: "New: France's solar, wind and batteries from the national register, by year and department; capacity factors and capture prices." },
      { href: "/repowering", title: "Repowering", text: "Where the ageing wind fleet is due for repowering, and what the next auction rounds are likely to bring." },
    ],
  },
  {
    id: "economics",
    title: "Economics",
    question: "What does it cost, and who earns from it?",
    items: [
      { href: "/profitability", title: "Profitability", text: "What awarded wind and solar projects earn: IRR by round, EEG then merchant, hurdles with a benchmark, the market price winners need." },
      { href: "/costs/wind", title: "Wind costs", text: "CAPEX and OPEX by component, sources compared, turbine prices." },
      { href: "/costs/solar", title: "Solar costs", text: "Investment by component and segment, the trend since 2010, award prices." },
      { href: "/transactions", title: "Transactions", text: "German wind, solar and storage deals since 2023, corporate moves, price ranges, who keeps or sells, parks built from several bids." },
      { href: "/players", title: "Players", text: "Developers, IPPs and utilities compared: champions, lean vs heavy, staff, capacity worldwide." },
    ],
  },
  {
    id: "infrastructure",
    title: "Grid & hubs",
    question: "Can the system take it?",
    items: [
      { href: "/grid", title: "Grid", text: "Grid operators, TSO areas, large consumers, redispatch costs and cross-border flows." },
      { href: "/hubs", title: "Multi-asset hubs", text: "Where wind, solar, batteries, gas and hydrogen meet; power, gas and H₂ networks; siting score." },
      { href: "/datacentres", title: "Data centres", text: "Where they are and are planned, what they need and cost, permits, and where new ones fit best." },
    ],
  },
  {
    id: "data",
    title: "Data & AI",
    question: "Dig in yourself, or let your AI do it.",
    items: [
      { href: "/reports", title: "Reports", text: "Quarterly reports: wind and solar auctions with topic reports, project economics, grid and data centres, transactions. Print or save as PDF." },
      { href: "/explore", title: "Explorer", text: "Filter all 9.6 million units by technology, status, size, region and date. Map, charts, CSV." },
      { href: "/connect", title: "Connect your AI", text: "A read-only MCP server: ask Claude or any MCP client about Germany's renewables." },
      { href: "/sources", title: "Data sources", text: "Every source with a link to the original, its licence and how it feeds into the site." },
      { href: "/downloads", title: "Downloads", text: "Reports (auction report as PDF) and datasheets as CSV: awards, rounds, pipeline, permits, repowering targets." },
      { href: "/about", title: "About", text: "Who built Wattlas and why." },
      { href: "/built", title: "How it's built", text: "Built in a month with Claude Code: the process, human corrections, checks and evals of the AI features." },
      { href: "/open-data", title: "Open data", text: "Every file behind the site, with licence and schema, ready to download or query." },
      { href: "/methodology", title: "Methodology", text: "Sources, definitions, models, known gaps and how each figure is checked." },
    ],
  },
];
