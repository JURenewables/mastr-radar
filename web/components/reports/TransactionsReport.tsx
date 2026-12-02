"use client";

// Transactions report: German wind, solar and storage deals (who sells, who
// buys, at what price), corporate moves and developer strategies.
// Reads auctions/strategy.json (contract v1.21) and costs/profitability.json.
import * as Plot from "@observablehq/plot";
import { useEffect, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { Loading } from "@/components/monitor/ui";
import { DealsByBuyer, DealsTable, FlowMatrix, HoldSell, ParksPanel, PriceRanges, Scaling, TYPE_LABEL, modelRefs, scalingStats, type StrategyFile } from "@/components/players/Transactions";
import { Appendix, BackPage, Exhibit, ExecSummary, Implications, ReportContents, ReportCover, axis, day, int, numbering, type ChapterDef, type EditionInfo } from "@/components/reports/kit";

const SRC_DEALS = "Company, fund, utility and advisor releases as linked; compiled by Wattlas";
const SRC_REG = "Bundesnetzagentur award lists, Marktstammdatenregister (operators); analysis Wattlas";
const TECH: Record<string, string> = { wind: "Wind", solar: "Solar", bess: "Storage", mixed: "Mixed" };
const STAGE: Record<string, string> = { platform: "Whole company", operating: "Operating", construction: "Under construction", ready_to_build: "Ready to build", development: "Development", mixed: "Mixed stages" };
const STAGE_COLOR: Record<string, string> = { "Whole company": "#0B3D3A", Operating: "#0d9488", "Under construction": "#2563eb", "Ready to build": "#f59e0b", Development: "#a3e635", "Mixed stages": "#94a3b8" };
const plural: Record<string, string> = { financial: "funds and investors", utility: "utilities", municipal: "municipal utilities", ipp: "IPPs", developer: "developers", energy_major: "energy majors", private: "private investors", public_market: "listed shareholders" };

const CHAPTERS: ChapterDef[] = [
  { n: 1, title: "Deal flow", lead: "How many deals, of what, and who sells to whom.", keys: ["byyear", "flows", "mix"] },
  { n: 2, title: "Corporate moves, entries and exits", lead: "Whole developers change hands; some players enter Germany, others leave.", keys: ["corporate"] },
  { n: 3, title: "Prices", lead: "What a megawatt is worth at each stage, where anyone published it.", keys: ["prices"] },
  { n: 4, title: "Strategies: keep, sell, scale", lead: "Which developers sell what they build, who buys, and how parks are put together.", keys: ["holdsell", "scaling", "parks"] },
];
const KICK: Record<string, string> = { byyear: "Deals by buyer type", flows: "Who sells to whom", mix: "Technology and stage", corporate: "Platforms, entries and exits", prices: "Price ranges", holdsell: "Keep or sell", scaling: "Scaling", parks: "One park, several bids" };

export function TransactionsReport({ version, base = "/data", edition }: { version: string; base?: string; edition?: EditionInfo }) {
  const [d, setD] = useState<StrategyFile | null>(null);
  const [prof, setProf] = useState<unknown>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const j = (p: string) => fetch(`${base}/${p}?v=${version}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([j("auctions/strategy.json"), j("costs/profitability.json")]).then(([s, p]) => {
      if (!s) return setFailed(true);
      setD(s);
      setProf(p);
    });
  }, [version, base]);
  if (failed) return <p className="py-10 text-ink-muted">Transaction data is not available yet; it is built with the next daily update.</p>;
  if (!d) return <Loading height={700} />;

  const deals = d.public_deals.deals;
  const de = deals.filter((x) => x.scope !== "europe");
  const parkMw = de.filter((x) => x.stage !== "platform" && x.status !== "reported").reduce((t, x) => t + (x.mw ?? 0), 0);
  const byType = Object.entries(de.reduce<Record<string, number>>((m, x) => ({ ...m, [x.buyer_type]: (m[x.buyer_type] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const sellersDev = de.filter((x) => x.seller_type === "developer").length;
  const corporate = deals.filter((x) => x.stage === "platform" || x.scope === "europe" || x.flow);
  const entries = deals.filter((x) => x.flow === "entry").map((x) => x.buyer);
  const exits = deals.filter((x) => x.flow === "exit").map((x) => x.seller ?? "");
  const groups = d.strategies.groups;
  const sellers = groups.filter((g) => g.model === "sells projects").map((g) => g.group);
  const dm = d.deal_match_summary;
  const s = d.parks.summary;
  const st = scalingStats(groups);
  const pts = d.public_deals.price_points ?? [];
  const years = [...new Set(de.map((x) => x.date.slice(0, 4)))].sort();
  const mixRows = de.map((x) => ({ t: TECH[x.technology] ?? x.technology, s: STAGE[x.stage ?? ""] ?? "Mixed stages" }));
  const techCount = Object.entries(de.reduce<Record<string, number>>((m, x) => ({ ...m, [x.technology]: (m[x.technology] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const operatingShare = de.filter((x) => x.stage === "operating" || x.stage === "construction").length / (de.length || 1);

  const has: Record<string, boolean> = { flows: de.some((x) => x.seller_type), corporate: corporate.length > 0, prices: pts.length > 0, holdsell: groups.some((g) => g.operating_awards >= 3), scaling: !!st.top, parks: (s.multi_award_parks ?? 0) > 0 };
  const { shown, chaps, dn, N, chapterFor } = numbering(CHAPTERS, has, [1, 2, 3, 4]);
  const exec = [
    { h: `${de.length} announced German deals since ${years[0] ?? "2023"}`, t: `About ${int(parkMw)} MW of parks and projects, plus whole companies; ${byType[0] ? `${plural[byType[0][0]] ?? byType[0][0]} buy most often (${byType[0][1]} deals)` : ""}.`, ex: N("byyear") },
    { h: `Developers sell: ${sellersDev} of ${de.length} deals`, t: "They develop, build and sell, and often stay on as operator for the buyer; funds buy at or near commissioning, utilities buy to own.", ex: N("flows") },
    { h: `${Math.round(operatingShare * 100)}% of deals are operating or under-construction parks`, t: `Wind dominates (${techCount.map(([k, v]) => `${TECH[k] ?? k} ${v}`).join(", ")}); ready-to-build rights trade less visibly.`, ex: N("mix") },
    { h: "Platforms change hands", t: `Energy majors and infrastructure funds buy developers${entries.length ? `; entering: ${entries.join(", ")}` : ""}${exits.length ? `; leaving: ${exits.join(", ")}` : ""}.`, ex: N("corporate") },
    { h: "Operating wind at about €1.2–1.7m per MW", t: "Disclosed prices are rare; battery rights about €0.15m per MW, solar rights €0.02–0.10m per MWp.", ex: N("prices") },
    { h: sellers.length ? `${sellers.slice(0, 3).join(", ")} sell what they build` : "Keep or sell", t: dm ? `The register hides most sales: in ${dm.still_seller_or_unknown} of ${dm.deals_matched} matched deals it still shows the seller or no group.` : "Share deals keep the project company, so the register often still shows the developer.", ex: N("holdsell") },
    { h: st.top ? `${st.top.group} scales with one turbine model` : "Scaling", t: `The ten largest groups build a median ${Math.round((st.bigMed ?? 0) * 100)}% with their main model, smaller ones ${Math.round((st.restMed ?? 0) * 100)}%.`, ex: N("scaling") },
    { h: `${int(s.multi_award_parks ?? 0)} parks built from several awards`, t: `${Math.round(((s.mw_multi ?? 0) / (s.mw_total || 1)) * 100)}% of awarded MW: one grid connection, shared roads, permits and O&M.`, ex: N("parks") },
  ].filter((e) => e.ex > 0);

  return (
    <article className="report mx-auto max-w-5xl xl:max-w-none">
      <ReportCover kicker="Transactions · Germany" title="Who buys, who sells." headline={`${de.length} deals since ${years[0] ?? "2023"}`} scene="transactions:full" edition={edition}
        text={`German wind, solar and storage deals: buyers and sellers, stages, corporate moves, entries and exits, prices per MW and developer strategies. ${shown.size} exhibits, each with a finding and what it means.`}
        stats={[["Deals (Germany)", int(de.length)], ["Parks and projects", `${(parkMw / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW`], ["Price points", int(pts.length)]]}
        footer={`Hand-checked public deals and the Marktstammdatenregister · Data as of ${day(d.as_of)}`} />

      <ReportContents chaps={chaps} dn={dn} N={N} shown={shown} kick={KICK} execCount={exec.length} extra="What it means · full deal list · method and caveats"
        howTo={["Deals are a hand-checked selection of announced transactions, not a complete list.", "Prices only where the parties published them; model values are marked as estimates."]}
        about={<p>Announcements by funds, utilities, IPPs, developers and advisors, each linked to its source; award lists of the Bundesnetzagentur and operators in the Marktstammdatenregister for the strategy exhibits. Rebuilt every night by Wattlas.</p>} />

      <ExecSummary title={`${exec.length} things to know about German renewables deals`} items={exec} asideTitle="Deals in numbers"
        aside={[
          ["German deals", int(de.length), `since ${years[0] ?? "–"}`],
          ["European deals", int(deals.length - de.length), "touching Germany"],
          ["Parks and projects", `${int(parkMw)} MW`, "excl. whole companies"],
          ["Sold by developers", int(sellersDev), `of ${de.length}`],
          ["Top buyer type", byType[0] ? (TYPE_LABEL[byType[0][0]] ?? byType[0][0]) : "–", byType[0] ? `${byType[0][1]} deals` : ""],
          ["Price points", int(pts.length), "disclosed or published"],
        ]} />

      <Exhibit n={N("byyear")} chapter={chapterFor("byyear")} kicker={KICK.byyear} source={SRC_DEALS}
        title={`${de.length} announced German deals since ${years[0] ?? "2023"}; ${byType[0] ? `${plural[byType[0][0]] ?? byType[0][0]} buy most often` : "a broad buyer base"}`}
        note="Germany only; a hand-checked selection of announced deals, not a complete list."
        sowhat={[
          "Exit routes are deep: a developer with a permit or an award usually finds a buyer before or at commissioning.",
          "Funds and asset managers want yield from parks under construction or just finished; utilities and Stadtwerke buy to own and supply customers.",
          "Count, not MW: one platform deal can outweigh dozens of park sales.",
        ]}>
        <DealsByBuyer deals={deals} />
      </Exhibit>

      <Exhibit n={N("flows")} chapter={chapterFor("flows")} kicker={KICK.flows} source={SRC_DEALS}
        title={`Developers sell, funds and utilities buy: ${sellersDev} of ${de.length} deals came from developers`}
        note="Number of deals by seller type (rows) and buyer type (columns); our classification."
        sowhat={[
          "Develop-build-sell is the dominant model: developers recycle capital into the next pipeline and often keep the operating mandate.",
          "Utility-to-fund and fund-to-fund sales are the secondary market: watch them as a price signal for operating parks.",
          "For buyers: competition for operating parks is high; earlier entry (ready to build) trades price for risk.",
        ]}>
        <FlowMatrix deals={deals} />
      </Exhibit>

      <Exhibit n={N("mix")} chapter={chapterFor("mix")} kicker={KICK.mix} source={SRC_DEALS}
        title={`Wind dominates the deal list; ${Math.round(operatingShare * 100)}% of deals are operating or under-construction parks`}
        note="Number of German deals by technology and stage."
        sowhat={[
          "Solar parks trade too, but smaller and more often off-market; storage deals are just starting, mostly as ready-to-build rights.",
          "Rights deals are under-reported: they are smaller and rarely announced, so the early-stage market is bigger than it looks.",
        ]}>
        <PlotFigure height={0} deps={[mixRows]} render={(width) => Plot.plot({
          width, height: 200, marginLeft: 70, ...axis(),
          x: { label: "deals", grid: true }, y: { label: null, domain: techCount.map(([k]) => TECH[k] ?? k) },
          color: { domain: Object.keys(STAGE_COLOR), range: Object.values(STAGE_COLOR), legend: true },
          marks: [Plot.barX(mixRows, Plot.groupY({ x: "count" }, { y: "t", fill: "s", inset: 1 })), Plot.ruleX([0])],
        })} />
      </Exhibit>

      <Exhibit n={N("corporate")} chapter={chapterFor("corporate")} kicker={KICK.corporate} source={SRC_DEALS}
        title="Platforms change hands: energy majors and infrastructure funds buy developers, some players leave"
        note="Takeovers of whole companies, European deals that touch Germany, and deals marked as a market entry or exit."
        sowhat={[
          "Entering or growing by buying developers: TotalEnergies (VSB), Vattenfall (Solizer), KKR with Viessmann (Encavis), CIP (Ørsted's onshore business).",
          "Leaving: Ørsted sold its European onshore business including Germany; restructurings move stakes (BayWa r.e., Enerparc).",
          "A platform buys a pipeline, a team and grid positions at once; expect more as large players chase 2030 volumes.",
        ]}>
        <DealsTable deals={corporate} />
      </Exhibit>

      <Exhibit n={N("prices")} chapter={chapterFor("prices")} kicker={KICK.prices} source="Deal announcements, Energiekontor results, Enerdatics, Voltpark; model values Wattlas"
        title="Few deals publish a price: operating wind changed hands at about €1.2–1.7m per MW, battery rights at about €0.15m"
        note="€m per MW. Dots: disclosed prices and a listed developer's sales revenue per MW sold; grey bars: published ranges; dashed: our model value (estimate, not a market price)."
        sowhat={[
          "Read disclosed prices as orientation: they mix countries, turbine ages and stages.",
          "Ready-to-build rights are worth a fraction of a built park; grid access, permit quality and the award set the premium.",
          "Our model values a newly built park above disclosed deals; treat it as an upper reference.",
        ]}>
        <PriceRanges points={pts} model={modelRefs(prof)} />
      </Exhibit>

      <Exhibit n={N("holdsell")} chapter={chapterFor("holdsell")} kicker={KICK.holdsell} source={SRC_REG}
        title={sellers.length ? `Developers like ${sellers.slice(0, 3).join(", ")} sell what they build; utilities keep it, but the register hides most sales` : "Who keeps and who sells its awarded parks"}
        note="Share of each group's operating awarded wind parks still operated by the group, by another group, or unclear."
        sowhat={[
          "Parks usually change hands as share deals: the project company keeps its name and address, so the register still shows the developer.",
          dm ? `Of ${dm.deals_with_parks} public deals naming parks, ${dm.deals_matched} match register units within 20%; in ${dm.still_seller_or_unknown} the register still shows the seller or no group.` : "Read green bars as an upper bound for keeping.",
          "A group with public sales sells, even if its parks still look like its own.",
        ]}>
        <HoldSell groups={groups} />
      </Exhibit>

      <Exhibit n={N("scaling")} chapter={chapterFor("scaling")} kicker={KICK.scaling} source={SRC_REG}
        title={st.top ? `${st.top.group} wins most and builds ${Math.round((st.top.top_model_share ?? 0) * 100)}% with one model; the ten largest groups use their main model for a median ${Math.round((st.bigMed ?? 0) * 100)}%` : "Scale and standardisation"}
        note="Awarded MW since 2019 against the share of the group's main turbine model; dot size = number of awards."
        sowhat={[
          `Large groups concentrate on one maker (median ${Math.round((st.bigMaker ?? 0) * 100)}% of MW): framework orders cut turbine and overhead cost per MW.`,
          "Scale spreads permitting, grid, legal and financing teams over more MW: a reason platforms are bought whole.",
        ]}>
        <Scaling groups={groups} />
      </Exhibit>

      <Exhibit n={N("parks")} chapter={chapterFor("parks")} kicker={KICK.parks} source={SRC_REG}
        title={`${int(s.multi_award_parks ?? 0)} wind parks were built from several auction awards: ${Math.round(((s.mw_multi ?? 0) / (s.mw_total || 1)) * 100)}% of awarded MW`}
        note="Park = grid connection point (Lokation) in the register."
        sowhat={[
          `Parks with several awards are larger (median ${s.median_mw_multi ?? "–"} vs ${s.median_mw_single ?? "–"} MW) and share connection, substation, roads and O&M: the main synergies.`,
          "Splitting bids across rounds spreads permit timing and price risk; buyers should check every award behind a park.",
        ]}>
        <ParksPanel p={d.parks} />
      </Exhibit>

      <Implications title="What this means for developers, IPPs and investors" items={[
        ["Developers", "a permit or award is liquid: plan the exit (rights, ready to build or turnkey) when you plan the bid."],
        ["Funds", "operating parks are crowded; earlier entry with a developer partner or a platform buys volume at a lower price per MW."],
        ["Utilities", "buying platforms brings pipeline and team at once; integration and pipeline quality decide the price."],
        ["Due diligence", "share deals hide behind unchanged project companies: check awards, permits and grid positions by MaStR ID, not by name."],
        ["Prices", "disclosed prices are rare; benchmark against yield, award value and remaining EEG years rather than headline €/MW."],
        ["Watch", "insolvencies and restructurings (BayWa r.e., Enerparc) can bring large portfolios to market at once."],
      ]} />

      <Appendix title="Full deal list and method" notes={[
        ...d.public_deals.notes,
        "Buyer and seller types are our classification. MW as reported; platform deals and reported (unconfirmed) deals are excluded from MW totals.",
        "Keep or sell: operator group by company name, then office address; a fund's project company registered at its operator's address counts for the operator.",
        "Sources: company, fund, utility and advisor releases as linked; Bundesnetzagentur award lists; Marktstammdatenregister, © Bundesnetzagentur, DL-DE-BY-2.0. Data processed by Wattlas.",
      ]}>
        <div className="mt-5"><DealsTable deals={deals} /></div>
      </Appendix>
      <BackPage />
    </article>
  );
}
