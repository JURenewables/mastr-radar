// Site index: one place for the header menu, the landing page and the sitemap.
export const BRAND = {
  name: "Wattlas",
  tagline: "The atlas of Germany's energy transition",
  description:
    "Renewables, auctions, costs, grid and markets in Germany, from official registers and open data. Updated daily, with sources and method on every chart.",
};

export interface NavTab {
  href: string;
  title: string;
}
export interface NavItem {
  href: string;
  title: string;
  text: string;
  /** Pages folded under this menu entry: shown as tabs on each of them. */
  tabs?: NavTab[];
}
export interface NavGroup {
  id: string;
  title: string;
  question: string;
  items: NavItem[];
}

// Simplified menu (Dec 2026): ten entries; related pages sit as tabs under one
// entry instead of each having its own menu line. No page was removed.
export const NAV: NavGroup[] = [
  {
    id: "buildout",
    title: "Build-out",
    question: "What is being built, where, and how fast?",
    items: [
      { href: "/monitor", title: "Energy transition", text: "37 years of build-out on a map, the 2030 targets, this year so far and a day of generation." },
      { href: "/wind", title: "Wind auctions", text: "Who wins onshore wind auctions and at what price, where projects go, turbines; repowering of the ageing fleet.", tabs: [{ href: "/wind", title: "Wind auctions" }, { href: "/repowering", title: "Repowering" }] },
      { href: "/solar", title: "Solar auctions", text: "Ground-mounted solar auctions, winners, batteries on site, yield, rooftops and balconies." },
      { href: "/outlook", title: "Energy outlook", text: "Targets, scenarios and our trend to 2045; electricity demand by sector." },
      { href: "/fr", title: "France", text: "France's solar, wind and batteries: build-out, tenders, players and grid." },
    ],
  },
  {
    id: "economics",
    title: "Economics & grid",
    question: "What does it cost, who earns, can the grid take it?",
    items: [
      { href: "/profitability", title: "Economics", text: "What awarded wind and solar projects earn, and what they cost: returns, capex and opex.", tabs: [{ href: "/profitability", title: "Returns" }, { href: "/costs/wind", title: "Wind costs" }, { href: "/costs/solar", title: "Solar costs" }] },
      { href: "/players", title: "Players & deals", text: "Developers, IPPs and utilities compared; wind, solar and storage deals since 2023.", tabs: [{ href: "/players", title: "Players" }, { href: "/transactions", title: "Transactions" }] },
      { href: "/grid", title: "Grid & data centres", text: "Grid operators, redispatch and flows; multi-asset hubs; data centres and where new ones fit.", tabs: [{ href: "/grid", title: "Grid" }, { href: "/hubs", title: "Multi-asset hubs" }, { href: "/datacentres", title: "Data centres" }] },
    ],
  },
  {
    id: "data",
    title: "Data & AI",
    question: "Dig in yourself, or let your AI do it.",
    items: [
      { href: "/reports", title: "Reports", text: "Quarterly reports: wind and solar auctions, project economics, grid and data centres, transactions. Print or save as PDF." },
      { href: "/explore", title: "Explorer", text: "Filter all 9.6 million units by technology, status, size, region and date. Map, charts, CSV." },
      { href: "/methodology", title: "Data & method", text: "Method, sources, open data and downloads, connecting your AI, and how Wattlas was built.", tabs: [{ href: "/methodology", title: "Method" }, { href: "/sources", title: "Sources" }, { href: "/open-data", title: "Open data" }, { href: "/downloads", title: "Downloads" }, { href: "/connect", title: "Connect your AI" }, { href: "/about", title: "About" }, { href: "/built", title: "How it's built" }] },
    ],
  },
];

/** The menu entry a page is folded under, with its tabs (or undefined). */
export function tabsFor(path: string): NavItem | undefined {
  return NAV.flatMap((g) => g.items).find((it) => it.tabs?.some((t) => t.href === path));
}
