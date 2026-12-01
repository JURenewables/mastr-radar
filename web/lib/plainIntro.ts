// Plain-language explanation of each page (for readers outside the energy industry).
export const PLAIN_TEXT: Record<string, string> = {
  "/":
    "Germany is replacing coal, gas and nuclear power with wind, solar and batteries. Every power plant, down to the solar panel on a balcony, must be listed in an official government register. Wattlas turns that register and other public data into maps and charts, updated every day. Pick a finding below or ask a question.",
  "/monitor":
    "How much green power Germany has built, where and how fast. The map shows every year since 1990; the charts compare the build-out with the government's 2030 targets. GW (gigawatt) measures capacity: 1 GW is roughly one large power station.",
  "/wind":
    "Wind farms on land get a guaranteed price for their power, which they win in government auctions: the cheapest bids win. This page shows who wins, at what price, where the new wind farms go and which turbines they use. ct/kWh = cents per kilowatt-hour, the price of electricity.",
  "/solar":
    "Large solar parks also win their guaranteed price in government auctions. This page shows prices, winners and where solar parks go, plus the millions of small rooftop and balcony systems on homes.",
  "/outlook":
    "Where things are heading: is Germany building wind and solar fast enough for its targets, and how much more electricity will the country need as cars, heating, industry and data centres switch from oil and gas to electricity? TWh (terawatt-hour) measures energy: Germany uses about 530 TWh a year today.",
  "/repowering":
    "Many wind turbines from the 2000s are reaching the end of their life. Replacing them with fewer, much bigger turbines on the same site is called repowering. This page shows where that is due, and what the next auctions are likely to bring.",
  "/costs/wind":
    "What it costs to build and run a wind farm (CAPEX = building costs, OPEX = yearly running costs), and how different studies compare. What projects earn is on the Profitability page.",
  "/profitability":
    "Whether the wind and solar projects that won government auctions earn enough for their investors. IRR is the yearly return on the money invested; the hurdle is the return investors need for the risk. Projects get a guaranteed minimum price for 20 years and keep any market price above it, then sell on the market.",
  "/costs/solar":
    "What it costs to build a solar park or a rooftop system, and how costs have fallen since 2010.",
  "/transactions":
    "Wind and solar parks are often built by one company and then sold to another, usually a fund, a utility or a large energy company. This page lists the publicly announced deals, the prices where they are known, and which companies keep or sell what they build.",
  "/players":
    "The companies behind the build-out: developers who plan and build wind and solar farms, investors and big utilities. Who wins the most, who builds fastest, and who does more with fewer staff.",
  "/grid":
    "Power must travel from wind farms in the north to cities and factories in the south. This page shows who runs the power lines, where the grid is too weak, how often wind farms are switched off because power cannot get through (curtailment), and what that costs.",
  "/hubs":
    "Places where several kinds of plants meet: wind, solar, batteries, gas plants and hydrogen production, often next to big factories. The map adds power lines, gas pipelines and the planned hydrogen network, and scores where new hubs fit best.",
  "/datacentres":
    "Data centres are buildings full of servers that run the internet and AI. They need as much electricity as a small town, plus cooling, fast internet links and space. This page shows where they are and are planned, what they need and cost, which permits they need, and which regions suit new ones.",
  "/explore":
    "The full register to explore yourself: filter all 9.6 million units by type, size, region and the date they went online, and see them on a map, in charts and in a table you can download.",
  "/open-data":
    "Every data file behind this site, free to download and reuse with the source named. For analysts and developers.",
  "/connect":
    "Connect an AI assistant such as Claude to Wattlas, so it can look up the data and answer your questions in plain language, with sources.",
  "/about":
    "Who made this site and why: a person working in renewables who wanted to make Germany's energy data easy to use for everyone.",
  "/built":
    "Behind the scenes: how this site was made by one person working with an AI coding assistant (Claude Code), the safety checks around it, and how the AI features are tested.",
  "/methodology":
    "How the numbers are made: where the data comes from, how it is cleaned and checked, and what it cannot tell you.",
};

// Picture band at the top of each page: one short line and three cartoon icons.
export const PAGE_ART: Record<string, { short: string; icons: [string, string, string] }> = {
  "/monitor": { short: "How much green power Germany has built, where, and how fast.", icons: ["map", "wind", "solar"] },
  "/wind": { short: "Wind farms bid for their price. Who wins, where they build, which turbines.", icons: ["wind", "tag", "players"] },
  "/solar": { short: "Solar parks, rooftops and balconies, and the auctions behind the big parks.", icons: ["solar", "tag", "battery"] },
  "/outlook": { short: "Are we building fast enough, and how much power will we need?", icons: ["outlook", "home", "dc"] },
  "/repowering": { short: "Old turbines make way for fewer, bigger ones. Where, and when.", icons: ["repower", "wind", "map"] },
  "/profitability": { short: "What awarded wind and solar projects earn, and the return investors need.", icons: ["costs", "chart", "tag"] },
  "/costs/wind": { short: "What a wind farm costs to build and run.", icons: ["costs", "wind", "chart"] },
  "/costs/solar": { short: "What solar costs to build, and how fast that fell.", icons: ["costs", "solar", "chart"] },
  "/transactions": { short: "Who sells wind and solar parks, who buys them, and at what price.", icons: ["players", "tag", "chart"] },
  "/players": { short: "The companies behind the build-out, and who is winning.", icons: ["players", "wind", "solar"] },
  "/grid": { short: "Getting power from the windy north to the cities in the south.", icons: ["grid", "wind", "map"] },
  "/hubs": { short: "Places where wind, solar, batteries, gas and hydrogen meet.", icons: ["hubs", "battery", "h2"] },
  "/datacentres": { short: "Server halls that need as much power as a small town. Where they go.", icons: ["dc", "grid", "map"] },
  "/explore": { short: "All 9.6 million units: filter, map and download them yourself.", icons: ["explore", "map", "download"] },
  "/open-data": { short: "Every file behind this site, free to download and reuse.", icons: ["download", "chart", "ai"] },
  "/connect": { short: "Let your AI assistant look things up here, with sources.", icons: ["ai", "chart", "map"] },
  "/about": { short: "Who made this, and why.", icons: ["person", "wind", "solar"] },
  "/built": { short: "How one person built this with an AI coding assistant.", icons: ["ai", "person", "chart"] },
  "/methodology": { short: "Where every number comes from, and what it cannot tell you.", icons: ["book", "chart", "explore"] },
};
