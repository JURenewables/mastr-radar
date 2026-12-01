// Data sources: one list for the landing-page diagram and the /sources page.
// Mirrors docs/sources.md (licences and access). Every URL is the page the
// pipeline reads from or the publisher's landing page for that dataset.

export interface Source {
  id: string;
  name: string;
  publisher: string;
  url: string;
  what: string;
  how: string;
  cadence: string;
  licence: string;
  pages: { href: string; label: string }[];
}

export interface SourceGroup {
  id: string;
  title: string;
  icon: string;
  tint: string;
  blurb: string;
  sources: Source[];
}

export const SOURCE_GROUPS: SourceGroup[] = [
  {
    id: "register",
    title: "Registers & maps",
    icon: "map",
    tint: "var(--accent)",
    blurb: "The backbone: every generation and storage unit in Germany, placed on official boundaries.",
    sources: [
      {
        id: "mastr",
        name: "Marktstammdatenregister (MaStR)",
        publisher: "Bundesnetzagentur",
        url: "https://www.marktstammdatenregister.de/MaStR/Datendownload",
        what: "The official register of every power plant, solar system, wind turbine and battery in Germany: almost 10 million units with technology, capacity, status, commissioning date, location (for companies), operator and technical details, plus permits, award numbers and grid connection data.",
        how: "Downloaded every day as the full bulk export (an XML zip of several GB), read by our own streaming reader into one clean table, checked, then aggregated into the maps, charts and tables. It is the source for build-out, repowering, the explorer, the pipeline tracker and the link between auctions and real turbines.",
        cadence: "Daily",
        licence: "© Bundesnetzagentur, DL-DE-BY-2.0, data processed",
        pages: [
          { href: "/monitor", label: "Build-out map" },
          { href: "/explore", label: "Explorer" },
          { href: "/repowering", label: "Repowering" },
          { href: "/players", label: "Pipeline tracker" },
        ],
      },
      {
        id: "bkg",
        name: "Administrative boundaries and population (VG250, VG250-EW)",
        publisher: "Federal Agency for Cartography and Geodesy (BKG)",
        url: "https://gdz.bkg.bund.de/index.php/default/open-data.html",
        what: "Boundaries of the 16 states and about 400 districts, with population per area.",
        how: "Turns unit locations into state and district totals, shades the maps by capacity per km², and gives \"per resident\" figures.",
        cadence: "Yearly",
        licence: "© GeoBasis-DE / BKG, dl-de/by-2-0",
        pages: [
          { href: "/monitor", label: "Maps" },
          { href: "/explore", label: "District totals" },
        ],
      },
    ],
  },
  {
    id: "auctions",
    title: "Auctions",
    icon: "costs",
    tint: "var(--tech-solar)",
    blurb: "Who won which subsidy round, at what price, and which turbines and parks belong to each award.",
    sources: [
      {
        id: "bnetza-wind",
        name: "Onshore wind auctions",
        publisher: "Bundesnetzagentur",
        url: "https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/Ausschreibungen/Wind_Onshore/start.html",
        what: "Results of every onshore wind round since 2019: volume, price cap and award prices, and the award list with each bidder, award number, capacity and the register numbers of the turbines.",
        how: "Award lists are linked to the register through the turbine numbers, so we see where awarded projects are, which turbines they use and whether they were built. Bidders are grouped into companies by name, office address and hand-checked sources.",
        cadence: "Each round (four a year)",
        licence: "Bundesnetzagentur, Datenlizenz Deutschland – Namensnennung, data processed",
        pages: [
          { href: "/wind", label: "Wind & auctions" },
          { href: "/players", label: "Players" },
          { href: "/profitability", label: "Profitability" },
        ],
      },
      {
        id: "bnetza-solar",
        name: "Solar and innovation auctions",
        publisher: "Bundesnetzagentur",
        url: "https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/Ausschreibungen/Solaranlagen1/start.html",
        what: "Ground-mounted solar rounds since 2019 and innovation rounds (solar plus storage) since 2020: award values, volumes and award lists.",
        how: "Matched to registered solar parks by award number to show winners, time to build, trackers, batteries on site and yields.",
        cadence: "Each round",
        licence: "Bundesnetzagentur, Datenlizenz Deutschland – Namensnennung, data processed",
        pages: [
          { href: "/solar", label: "Solar & auctions" },
          { href: "/profitability#solar", label: "Solar returns" },
        ],
      },
    ],
  },
  {
    id: "weather",
    title: "Weather & climate",
    icon: "wind",
    tint: "var(--tech-wind-onshore)",
    blurb: "How windy and sunny each site is, to estimate what a turbine or park produces.",
    sources: [
      {
        id: "dwd-wind",
        name: "Wind atlas (200 m grid, 10–100 m height)",
        publisher: "Deutscher Wetterdienst (DWD)",
        url: "https://opendata.dwd.de/climate_environment/CDC/grids_germany/multi_annual/wind_parameters/resol_200x200/",
        what: "Long-term mean wind speed and its distribution for every 200 m square of Germany.",
        how: "Gives the wind at each awarded and old turbine; with a power curve it estimates yield, site quality and returns, and the wind column in the repowering targets.",
        cadence: "Static (long-term means)",
        licence: "Deutscher Wetterdienst, CC BY 4.0",
        pages: [
          { href: "/wind", label: "Site quality" },
          { href: "/repowering", label: "Repowering targets" },
          { href: "/profitability", label: "Profitability" },
        ],
      },
      {
        id: "dwd-radiation",
        name: "Solar radiation grid (1 km, 1991–2020)",
        publisher: "Deutscher Wetterdienst (DWD)",
        url: "https://opendata.dwd.de/climate_environment/CDC/grids_germany/multi_annual/radiation_global/",
        what: "Mean yearly solar radiation for every square kilometre.",
        how: "Estimates the yield of each awarded solar park and its return.",
        cadence: "Static (long-term means)",
        licence: "Deutscher Wetterdienst, CC BY 4.0",
        pages: [
          { href: "/solar", label: "Solar yields" },
          { href: "/profitability#solar", label: "Solar returns" },
        ],
      },
      {
        id: "dwd-stations",
        name: "Weather station observations",
        publisher: "Deutscher Wetterdienst (DWD)",
        url: "https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/",
        what: "Measured sunshine and wind per weather station.",
        how: "Explains a day of generation: why solar or wind output was high or low.",
        cadence: "Daily",
        licence: "Deutscher Wetterdienst, CC BY 4.0",
        pages: [{ href: "/monitor", label: "A day of generation" }],
      },
    ],
  },
  {
    id: "markets",
    title: "Markets & grid",
    icon: "grid",
    tint: "var(--tech-hydro)",
    blurb: "What the system does with the power: generation, prices, bottlenecks and flows across borders.",
    sources: [
      {
        id: "smard",
        name: "SMARD electricity market data",
        publisher: "Bundesnetzagentur",
        url: "https://www.smard.de/",
        what: "Generation per technology, demand and day-ahead prices in 15-minute and hourly steps.",
        how: "Drives the daily generation view and the capture prices (what wind and solar actually earn, per year since 2019 and over the last 12 months) used in the return estimates and as the start of the merchant price path.",
        cadence: "Daily",
        licence: "Bundesnetzagentur | SMARD.de, CC BY 4.0",
        pages: [
          { href: "/monitor", label: "A day of generation" },
          { href: "/profitability", label: "Market values" },
          { href: "/reports/wind-auction", label: "Auction report" },
        ],
      },
      {
        id: "netztransparenz",
        name: "Redispatch and countertrading",
        publisher: "Netztransparenz.de (the four German TSOs)",
        url: "https://www.netztransparenz.de/",
        what: "Interventions by the transmission system operators to relieve grid bottlenecks since 2021.",
        how: "Summed into monthly totals and top lists (never raw rows) to show where and how often the grid is congested.",
        cadence: "Daily",
        licence: "Netztransparenz.de (German TSOs), aggregates processed by Wattlas",
        pages: [
          { href: "/grid", label: "Grid" },
          { href: "/hubs", label: "Curtailment near hubs" },
        ],
      },
      {
        id: "entsoe",
        name: "Cross-border physical flows",
        publisher: "ENTSO-E Transparency Platform",
        url: "https://transparency.entsoe.eu/",
        what: "Electricity flowing between Germany and its neighbours.",
        how: "Shows imports and exports by neighbour and over time.",
        cadence: "Daily",
        licence: "ENTSO-E Transparency Platform",
        pages: [{ href: "/grid", label: "Flows" }],
      },
      {
        id: "osm-grid",
        name: "High-voltage grid (OpenStreetMap via PyPSA-Eur)",
        publisher: "OpenStreetMap contributors, PyPSA-Eur",
        url: "https://zenodo.org/records/23896564",
        what: "Power lines of 220 kV and more, and substations.",
        how: "Distance to the extra-high-voltage grid in the hub and data-centre siting screens, and the grid layer on those maps.",
        cadence: "On update",
        licence: "© OpenStreetMap contributors, ODbL",
        pages: [
          { href: "/hubs", label: "Hubs" },
          { href: "/datacentres", label: "Data centres" },
        ],
      },
      {
        id: "gas-h2",
        name: "Gas pipelines and hydrogen core network",
        publisher: "SciGRID_gas (DLR); Bundesnetzagentur",
        url: "https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/Wasserstoff/start.html",
        what: "Gas transmission pipelines (SciGRID_gas, Zenodo 5079748) and the approved hydrogen core network.",
        how: "Gas and hydrogen layers and distances in the multi-asset hub siting screen.",
        cadence: "On update",
        licence: "SciGRID_gas, DLR, CC BY 4.0; Bundesnetzagentur, Datenlizenz Deutschland",
        pages: [{ href: "/hubs", label: "Hubs" }],
      },
    ],
  },
  {
    id: "studies",
    title: "Studies & companies",
    icon: "players",
    tint: "var(--lime)",
    blurb: "Context the registers cannot give: costs, targets and scenarios, and what companies report.",
    sources: [
      {
        id: "costs",
        name: "Cost studies",
        publisher: "Deutsche WindGuard, Fraunhofer ISE, Danish Energy Agency, IRENA",
        url: "https://ens.dk/en/analyses-and-statistics/technology-data-generation-electricity-and-district-heating",
        what: "Investment and operating costs for wind and solar by component, trends and projections.",
        how: "Cost benchmarks on the cost pages and the cost inputs of the return model; each figure carries its study, edition and page.",
        cadence: "When a new edition appears",
        licence: "Figures cited with source; Danish Energy Agency CC BY 4.0",
        pages: [
          { href: "/costs/wind", label: "Wind costs" },
          { href: "/costs/solar", label: "Solar costs" },
        ],
      },
      {
        id: "deals",
        name: "Deal announcements",
        publisher: "Companies, funds, utilities, advisors (law firms, M&A advisors) and trade press",
        url: "https://www.renewable-energy-industry.com/news/press-releases",
        what: "Publicly announced sales and purchases of German wind, solar and storage parks, portfolios, project rights and companies, and the few published prices.",
        how: "The deal list, corporate moves and price ranges on the Transactions page and in the auction report; each deal links its source. Park names are checked against the register for review.",
        cadence: "Hand-checked, updated when new deals are announced",
        licence: "Facts cited with source; no texts copied",
        pages: [
          { href: "/transactions", label: "Transactions" },
          { href: "/reports/wind-auction", label: "Auction report" },
        ],
      },
      {
        id: "coc",
        name: "Cost-of-capital benchmarks",
        publisher: "IRENA, Fraunhofer ISI (AURES II), Agora Energiewende, Grant Thornton, Sánchez Canales & Hirth; ECB for the Bund yield",
        url: "https://www.irena.org/Publications/2023/May/The-cost-of-financing-for-renewable-power",
        what: "Published cost of capital and risk premiums for onshore wind and solar: levels for Germany, premiums of merchant over contracted and regulated revenue, and the 10-year Bund yield.",
        how: "Benchmark for our regulated, contracted and merchant hurdles on the cost pages and in the auction report; each figure links its study.",
        cadence: "When a new study appears; Bund yield updated by hand",
        licence: "Figures cited with source; IRENA material free to use with attribution; arXiv paper CC BY 4.0",
        pages: [
          { href: "/profitability", label: "Hurdle benchmark" },
          { href: "/reports/wind-auction", label: "Auction report" },
        ],
      },
      {
        id: "ariadne",
        name: "Ariadne scenarios to 2045",
        publisher: "Kopernikus-Projekt Ariadne (PIK and partners, funded by the Federal Research Ministry)",
        url: "https://ariadne2.apps.ece.iiasa.ac.at/en",
        what: "Open scenarios for a climate-neutral Germany in 2045, including the wholesale electricity price per five-year step (PyPSA-DE model, six scenarios).",
        how: "The merchant price path of the return model: the technology-mix scenario's wholesale price, times what wind and solar capture today. Used for the full-life and merchant cases of past awards; no EEG or award forecast.",
        cadence: "When a new scenario report appears (current: 2025)",
        licence: "CC BY 4.0, © Ariadne Konsortium; cite the scenario report (doi 10.48485/pik.2025.003)",
        pages: [
          { href: "/profitability", label: "Market price path" },
          { href: "/reports/wind-auction", label: "Auction report" },
        ],
      },
      {
        id: "scenarios",
        name: "Targets and scenarios",
        publisher: "EEG and WindSeeG (law), BNetzA grid development plan, Agora Energiewende, IEA and others",
        url: "https://www.gesetze-im-internet.de/eeg_2014/__4.html",
        what: "Legal expansion targets, grid-planning scenarios and independent pathways to 2045.",
        how: "Compared with the register trend on the outlook and build-out pages: are we on track?",
        cadence: "When updated",
        licence: "Official works; figures quoted with source",
        pages: [
          { href: "/outlook", label: "Energy outlook" },
          { href: "/monitor", label: "2030 targets" },
        ],
      },
      {
        id: "companies",
        name: "Company reports and press",
        publisher: "Annual reports, press releases, trade press, Lobbyregister",
        url: "/methodology",
        what: "Staff, earnings, capacity worldwide, financing and announced auction wins of the main players.",
        how: "Hand-checked facts for the players page and to assign auction awards that bidders' names do not reveal. Every statement links to its source.",
        cadence: "Checked by hand",
        licence: "Facts restated in our own words, with a link",
        pages: [
          { href: "/players", label: "Players" },
          { href: "/wind", label: "Auction winners" },
        ],
      },
      {
        id: "energy-charts",
        name: "Energy-Charts (cross-check only)",
        publisher: "Fraunhofer ISE",
        url: "https://www.energy-charts.info/",
        what: "Installed capacity per technology.",
        how: "Not shown: every day our totals are compared with it, and a large gap raises a warning before data goes live.",
        cadence: "Daily",
        licence: "Not redistributed",
        pages: [{ href: "/methodology", label: "Quality checks" }],
      },
    ],
  },
];

export const ALL_SOURCES = SOURCE_GROUPS.flatMap((g) => g.sources);
