"use client";

// /transactions: public deals, corporate moves, price ranges, who keeps and who
// sells, scaling and parks built from several bids.
import { useEffect, useState } from "react";

import { Loading, Section } from "@/components/monitor/ui";
import { DealsByBuyer, DealsTable, FlowMatrix, HoldSell, ParksPanel, PriceRanges, Scaling, modelRefs, scalingStats, type StrategyFile } from "@/components/players/Transactions";

const n0 = (v: number) => Math.round(v).toLocaleString("en-GB");
const SRC_DEALS = <>Sources: company, fund, utility and advisor press releases and trade press as linked per deal; a selection, not a complete list. Compiled by Wattlas.</>;
const SRC_REG = <>Source: Marktstammdatenregister and Bundesnetzagentur auction results, © Bundesnetzagentur (DL-DE-BY-2.0); company groups and deals by Wattlas.</>;

export function TransactionsPage({ version }: { version: string }) {
  const [d, setD] = useState<StrategyFile | null>(null);
  const [prof, setProf] = useState<unknown>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch(`/data/auctions/strategy.json?v=${version}`).then((r) => r.json()).then(setD).catch(() => setFailed(true));
    fetch(`/data/costs/profitability.json?v=${version}`).then((r) => r.json()).then(setProf).catch(() => {});
  }, [version]);
  if (failed) return <p className="py-10 text-ink-muted">Transaction data is not available yet; it is built with the next daily update.</p>;
  if (!d) return <Loading height={500} />;
  const deals = d.public_deals.deals;
  const de = deals.filter((x) => x.scope !== "europe");
  const mw = de.filter((x) => x.stage !== "platform" && x.status !== "reported").reduce((t, x) => t + (x.mw ?? 0), 0);
  const byType = Object.entries(de.reduce<Record<string, number>>((m, x) => ({ ...m, [x.buyer_type]: (m[x.buyer_type] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const sellersDev = de.filter((x) => x.seller_type === "developer").length;
  const corporate = deals.filter((x) => x.stage === "platform" || x.scope === "europe" || x.flow);
  const groups = d.strategies.groups;
  const sellers = groups.filter((g) => g.model === "sells projects").map((g) => g.group);
  const dm = d.deal_match_summary;
  const s = d.parks.summary;
  return (
    <>
      <Section id="deals" eyebrow="Public deals" asOf={d.as_of} source={SRC_DEALS}
        title={`${de.length} announced German deals since 2023, about ${n0(mw)} MW of parks and projects; ${({ financial: "funds and investors", utility: "utilities", municipal: "municipal utilities", ipp: "IPPs", developer: "developers", energy_major: "energy majors" } as Record<string, string>)[byType[0]?.[0]] ?? "funds"} buy most, developers sell most`}
        subtitle="Onshore wind, solar and battery storage: parks, portfolios, project rights and whole companies, with seller, buyer, stage and source. Prices only where the parties published them."
        takeaways={[
          `${sellersDev} of ${de.length} deals were sold by developers: they develop, build and sell, and often keep running the park as operator for the buyer.`,
          "Funds and asset managers (KGAL, Qualitas, Union Investment, Encavis Asset Management) buy parks under construction or just finished; utilities and municipal utilities buy finished or ready-to-build parks to own them.",
          "Whole companies change hands too: TotalEnergies bought VSB, KKR took over Encavis, Vattenfall bought Solizer.",
        ]}
        caveats={[...d.public_deals.notes, "Buyer and seller types are our classification."]}>
        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <div><p className="mb-1 text-sm font-semibold">Deals per year by buyer type</p><DealsByBuyer deals={deals} /></div>
          <div><p className="mb-1 text-sm font-semibold">Who sells to whom (number of deals)</p><FlowMatrix deals={deals} /></div>
        </div>
        <div className="mt-6"><DealsTable deals={deals} /></div>
      </Section>

      <Section id="corporate" eyebrow="Corporate moves" asOf={d.as_of} source={SRC_DEALS}
        title="Platforms change hands: energy majors and infrastructure funds buy developers, some players leave"
        subtitle="Takeovers of whole companies and European deals that touch the German market, with market entries and exits where the parties say so."
        takeaways={[
          "Entering or growing by buying developers: TotalEnergies (VSB), Vattenfall (Solizer), KKR with Viessmann (Encavis), Copenhagen Infrastructure Partners (Ørsted's onshore business, now Perigus Energy).",
          "Leaving: Ørsted sold its European onshore business including Germany; Shell sold its European onshore business (no German assets reported).",
          "Restructurings move stakes: Energy Infrastructure Partners took the majority in BayWa r.e.; the insolvent Enerparc is being sold.",
        ]}
        caveats={["Entry and exit are only marked where a source says so."]}>
        <DealsTable deals={corporate} />
      </Section>

      <Section id="prices" eyebrow="Price ranges" asOf={d.as_of} source={<>Sources as listed below; model values from the Wattlas profitability model (costs/profitability.json).</>}
        title="Few deals publish a price: operating wind changed hands at about €1.2–1.7m per MW, battery rights at about €0.15m"
        subtitle="Acquisition prices in €m per MW: disclosed deal prices, a listed developer's project-sales revenue per MW sold, published benchmarks, and our model value as a reference."
        takeaways={[
          "Disclosed prices are rare and mix countries, ages and stages; read them as orientation, not as a price list.",
          "Ready-to-build rights are worth a fraction of a finished park: about €0.05–0.16m per MW for batteries, €0.02–0.10m per MWp for solar (sources below).",
          "Our model values a newly built park above the disclosed deals; with today's market path it is probably too optimistic for wind (see What bidders price in on the Profitability page).",
        ]}
        caveats={["Developer revenue per MW mixes turnkey sales (full price) and rights (premium only) and depends on when revenue is booked.", "Model values: pre-tax, our assumptions and hurdle rates, latest auction round median; an estimate, not a market price."]}>
        <PriceRanges points={d.public_deals.price_points ?? []} model={modelRefs(prof)} />
      </Section>

      <Section id="strategies" eyebrow="Keep or sell" asOf={d.as_of} source={SRC_REG}
        title={`Developers like ${sellers.slice(0, 3).join(", ")} sell what they build; utilities keep it, but the register hides most sales`}
        subtitle="For each company group: of its operating awarded wind parks, the share still operated by the group, by another group, or unclear; plus its public sales and buys from the deal list."
        takeaways={[
          "Parks are usually sold as a share deal: the project company keeps its name and often its address with the developer, who stays on as operator. The register then still shows the developer.",
          dm ? `Of ${dm.deals_with_parks} public deals naming parks, ${dm.deals_matched} match register units within 20 % of the reported MW; in ${dm.still_seller_or_unknown} of them the register still shows the seller or no group.` : "",
          "So read the green bars as an upper bound for keeping: a group with public sales sells, even if its parks still look like its own.",
        ].filter(Boolean)}
        caveats={["Operator group by company name, then office address; a fund's project company registered at its operator's address counts for the operator.", `Covers ${d.strategies.coverage.operating_named} operating awards of groups attributed by name.`]}>
        <HoldSell groups={groups} />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm font-semibold">Visible buyers of awarded parks (register)</p>
            <ul className="mt-2 space-y-1 text-[13px]">{d.strategies.buyers.slice(0, 8).map((b) => (<li key={b.group}><b>{b.group}</b>: {n0(b.mw)} MW from {b.from.join(", ")}</li>))}</ul>
          </div>
          <div>
            <p className="text-sm font-semibold">Most active in public deals</p>
            <ul className="mt-2 space-y-1 text-[13px]">{groups.filter((g) => g.public_sales || g.public_buys).sort((a, b) => b.public_sales + b.public_buys - a.public_sales - a.public_buys).slice(0, 8).map((g) => (<li key={g.group}><b>{g.group}</b>: {g.public_sales} sold, {g.public_buys} bought</li>))}</ul>
          </div>
        </div>
      </Section>

      <Section id="scaling" eyebrow="Scaling" asOf={d.as_of} source={SRC_REG}
        title={(() => { const st = scalingStats(groups); return st.top ? `${st.top.group} wins most and builds ${Math.round((st.top.top_model_share ?? 0) * 100)} % with one model; the ten largest groups use their main model for a median ${Math.round((st.bigMed ?? 0) * 100)} %, smaller ones ${Math.round((st.restMed ?? 0) * 100)} %` : "Volume and turbine standardisation"; })()}
        subtitle="Awarded MW since 2019 against the share of the group's main turbine model; dot size = number of awards. Standardisation points to framework agreements with one maker, which lower turbine prices and overhead per MW."
        takeaways={[
          `Large groups concentrate on one maker (median ${Math.round((scalingStats(groups).bigMaker ?? 0) * 100)} % of their MW with their main maker) more than on one model: framework orders with a maker (for example UKA with Nordex) cut purchase cost while sites still dictate the model.`,
          "Scale also spreads overhead (permitting, grid, legal, financing teams) over more MW; the players page compares staff per MW.",
          "Smaller and local developers mix makers from park to park, as sites and availability dictate.",
        ]}
        caveats={["Turbine prices are not published; standardisation is a proxy for buying power, not proof of lower prices."]}>
        <Scaling groups={groups} />
      </Section>

      <Section id="parks" eyebrow="One park, several bids" asOf={d.as_of} source={SRC_REG}
        title={`${n0(s.multi_award_parks ?? 0)} wind parks were built from several auction awards: ${Math.round(((s.mw_multi ?? 0) / (s.mw_total || 1)) * 100)} % of awarded MW`}
        subtitle="Awards grouped by the grid connection point their turbines share. Developers split a park into several bids (per permit or turbine) or bid parts of it in different rounds."
        takeaways={[
          `Parks with several awards are much larger (median ${s.median_mw_multi} MW vs ${s.median_mw_single} MW) and share one grid connection, substation, roads, permits, O&M crew and financing: the main synergies.`,
          `${n0(s.multi_round_parks ?? 0)} parks were bid across several rounds, a median ${s.median_months_first_last_bid} months apart, with a median spread of ${s.median_ct_spread_split_rounds} ct/kWh between their awards: splitting spreads permit timing and price risk.`,
          `In ${Math.round((s.same_group_share ?? 0) * 100)} % of these parks all awards belong to one group; the rest combine several owners on one connection point.`,
        ]}
        caveats={["Park = grid connection point (Lokation) in the register; awards without linked turbines are not counted."]}>
        <ParksPanel p={d.parks} />
      </Section>
    </>
  );
}
