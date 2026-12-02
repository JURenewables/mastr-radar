"use client";

// France market report (contract v1.23, fr-0.1): build-out against PPE2,
// departments and regions, site sizes and grid levels, real capacity factors,
// capture prices and the newest large sites. Reads data/fr/* only. Sections
// without data are left out and the exhibits renumber.
import * as Plot from "@observablehq/plot";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import * as C from "@/components/fr/charts";
import { SitesTable } from "@/components/fr/FranceDashboard";
import { Loading } from "@/components/monitor/ui";
import { Appendix, BackPage, Exhibit, ExecSummary, Implications, ReportContents, ReportCover, day, int, numbering, type ChapterDef, type EditionInfo } from "@/components/reports/kit";
import { FR_GEO_SOURCE, FR_MARKET_SOURCE, type FrGrid, type FrPlayers, type FrTech, frColor, frDate, frGridTechColor, gw, useFrJson, useFrance } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

const CHAPTERS: ChapterDef[] = [
  { n: 1, title: "Build-out", lead: "How fast France adds solar, wind and batteries, and how far the 2028 targets are.", keys: ["buildout", "targets", "months"] },
  { n: 5, title: "CRE tenders", lead: "What the PPE2 tenders pay, and how much competition each round draws.", keys: ["tprice", "tcomp"] },
  { n: 2, title: "Where", lead: "Departments and regions: where capacity sits and where it is added.", keys: ["mapsolar", "mapwind", "regions"] },
  { n: 3, title: "Sites and grid", lead: "How big French sites are, where they connect, and the newest large ones.", keys: ["sizes", "grid", "sites"] },
  { n: 4, title: "Yield and market", lead: "What sites really produce and what the market pays for it.", keys: ["yield", "market"] },
  { n: 6, title: "Players and deals", lead: "Who operates French wind, who converts bids into awards, and who buys.", keys: ["operators", "deals"] },
  { n: 7, title: "Pipeline, repowering and grid", lead: "What comes next, which parks are due for renewal, and where the grid gets tight.", keys: ["devpipe", "repower", "constraints"] },
];
const KICK: Record<string, string> = { tprice: "Award prices", tcomp: "Competition", buildout: "Build-out by year", targets: "PPE2 targets", months: "Month by month", mapsolar: "Solar by department", mapwind: "Wind by department", regions: "Regions", sizes: "Site sizes", grid: "Grid level", sites: "Newest large sites", yield: "Capacity factors", market: "Capture prices", operators: "Wind operators", deals: "Transactions", devpipe: "Projects in development", repower: "Repowering", constraints: "Grid constraints" };
const ALL: FrTech[] = ["solar", "wind_onshore", "wind_offshore", "storage"];

export function FranceReport({ version, base = "/data", edition }: { version: string; base?: string; edition?: EditionInfo }) {
  const d = useFrance(version, base);
  const pl = useFrJson<FrPlayers>("players.json", version, base);
  const grid = useFrJson<FrGrid>("grid.json", version, base);
  if (d === null || pl === null || grid === null) return <Loading height={700} />;
  if (d === false) return <p className="py-10 text-ink-muted">French data is not in this edition. The live edition has it once the nightly run has built the French files.</p>;

  const o = d.overview;
  const asOf = frDate(o.as_of);
  const SRC = `Registre national des installations de production et de stockage d'électricité (RTE, Enedis, EDF SEI; ODRÉ, Licence Ouverte 2.0), snapshot of ${asOf}; analysis Wattlas`;
  const late = "Sites can be registered weeks after commissioning; the last months before the snapshot are incomplete.";
  const total = (t: FrTech) => o.totals.find((x) => x.technology === t);
  const year = Number(o.as_of.slice(0, 4));

  const b = C.buildout(d, ALL);
  const bw = C.buildout(d, ["wind_onshore", "wind_offshore"]);
  const tg = C.targets(d, ["solar", "wind_onshore", "wind_offshore"]);
  const mo = C.months(d, ALL);
  const ms = C.depMap(d, "solar");
  const mw = C.depMap(d, "wind_onshore");
  const rg = C.regions(d, ALL);
  const sz = C.sizes(d, ["solar", "wind_onshore", "storage"]);
  const vt = C.voltage(d, ["solar", "wind_onshore", "storage"]);
  const yl = C.yields(d, ["solar", "wind_onshore"]);
  const mk = C.market(d, "all");
  const sites = d.sites.sites;
  const recent = sites.filter((s) => s.commissioned >= `${year - 1}-01-01`);
  const ys = C.ytd(d, "solar");
  const yb = C.ytd(d, "storage");
  const tSolar = tg?.per.find((p) => p.t === "solar");
  const tWind = tg?.per.find((p) => p.t === "wind_onshore");
  const windCf = yl ? yl.nat("wind_onshore") : 0;
  const solarCf = yl ? yl.nat("solar") : 0;

  const tt = C.tenders(d, ["wind", "solar_ground", "solar_roof", "neutral"]);
  const tw = tt?.last("wind");
  const tsg = tt?.last("solar_ground");
  const tsr = tt?.last("solar_roof");
  const ax = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
  const opsAll = pl ? (pl.wind_farms?.groups ?? []).filter((g) => g.mw_est > 0) : [];
  const ops = opsAll.slice(0, 12);
  const deals = pl ? (pl.deals?.deals ?? []) : [];
  const rep = pl ? pl.repowering : undefined;
  const gProj = grid ? (grid.projects?.rows ?? []).filter((r) => (r.mw ?? 0) > 0) : [];
  const gTot = (reg: string) => gProj.filter((x) => x.region === reg).reduce((a, b) => a + (b.mw ?? 0), 0);
  const gOrder = [...new Set(gProj.map((x) => x.region))].sort((a, b) => gTot(b) - gTot(a));
  const cons = grid ? grid.constraints : undefined;
  const has: Record<string, boolean> = { operators: ops.length > 0, deals: deals.length > 0, devpipe: gProj.length > 0, repower: !!rep, constraints: !!cons?.count, tprice: !!tt, tcomp: !!tt, targets: !!tg, yield: !!yl, market: !!mk, sites: sites.length > 0 };
  const { shown, chaps, dn, N, chapterFor } = numbering(CHAPTERS, has, [1, 5, 2, 3, 4, 6, 7]);

  const exec = [
    { h: b.title, t: `Solar, wind and batteries together: ${gw(total("solar")?.mw ?? 0)} solar, ${gw(total("wind_onshore")?.mw ?? 0)} onshore and ${gw(total("wind_offshore")?.mw ?? 0)} offshore wind, ${gw(total("storage")?.mw ?? 0)} batteries in the register.`, ex: N("buildout") },
    tSolar && { h: `Solar needs ${tSolar.need.toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW a year to reach the PPE2 floor`, t: `${tSolar.last.gw.toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW in ${tSolar.last.year} against ${tSolar.lo}–${tSolar.hi} GW for 2028${tWind ? `; onshore wind needs ${tWind.need.toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW a year for ${tWind.lo}–${tWind.hi} GW` : ""}.`, ex: N("targets") },
    tt && tw && tsg && { h: `Tenders clear lower: wind ${tw.award_price.toLocaleString("en-GB", { maximumFractionDigits: 1 })}, ground solar ${tsg.award_price.toLocaleString("en-GB", { maximumFractionDigits: 1 })} €/MWh`, t: `Latest rounds (wind ${tw.period}, ground solar ${tsg.period}${tsr ? `, rooftop ${tsr.period} at ${tsr.award_price.toLocaleString("en-GB", { maximumFractionDigits: 1 })} €/MWh` : ""}): prices fell from the 2023–25 plateau as competition returned.`, ex: N("tprice") },
    tt && tw && tw.bids_mw != null && { h: `Wind round ${tw.period} drew ${(tw.bids_mw / tw.volume_mw).toFixed(1)}× the volume in bids`, t: `${tt.under.length} of ${tt.rows.length} rounds since 2021 awarded less than 95% of the volume called; recent rounds are oversubscribed.`, ex: N("tcomp") },
    { h: `${ys.now > ys.before ? "Solar is ahead of last year" : "Solar is behind last year"}: ${gw(ys.now)} in Jan–${ys.monthName} ${year}`, t: `${gw(ys.before)} in the same months of ${year - 1}; batteries ${gw(yb.now)} vs ${gw(yb.before)}. ${late}`, ex: N("months") },
    { h: ms.title, t: `Solar sits in the south and south-west: ${ms.top.slice(0, 3).map((x) => x.name).join(", ")} lead.`, ex: N("mapsolar") },
    { h: mw.title, t: `Onshore wind sits in the north and east: ${mw.top.slice(0, 3).map((x) => x.name).join(", ")} lead.`, ex: N("mapwind") },
    { h: sz.title, t: "A French site is a whole park; most solar MW are in parks and large roofs between 0.1 and 50 MW.", ex: N("sizes") },
    yl && { h: `Real capacity factors: wind ${Math.round(windCf * 100)}%, solar ${Math.round(solarCf * 100)}%`, t: `From the energy each site fed in over 12 months. Best wind region ${yl.best.region}; spread between regions is a siting signal.`, ex: N("yield") },
    mk && { h: mk.title, t: `Wind captured ${Math.round(mk.rate("wind") * 100)}%. ${int(mk.negative)} negative-price hours in 12 months: cannibalisation has arrived in France too.`, ex: N("market") },
    { h: `${int(recent.length)} sites of 1 MW and more since January ${year - 1}`, t: "Listed by commune and department; no names or operators in the register.", ex: N("sites") },
  ].filter((e): e is { h: string; t: string; ex: number } => !!e && e.ex > 0);

  return (
    <article className="report mx-auto max-w-5xl xl:max-w-none">
      <ReportCover kicker="Solar · wind · batteries · France" title="France, site by site." headline={b.title} scene="france:full" edition={edition}
        text={`France from the national register of production and storage sites: build-out against the PPE2 targets, departments and regions, sizes and grid levels, real capacity factors and capture prices. ${shown.size} exhibits, each with a finding and what it means.`}
        stats={[["Solar", gw(total("solar")?.mw ?? 0)], ["Onshore wind", gw(total("wind_onshore")?.mw ?? 0)], ["Batteries", gw(total("storage")?.mw ?? 0)]]}
        footer={`National register (RTE, Enedis, EDF SEI via ODRÉ) and Energy-Charts · Snapshot of ${day(o.as_of)}`} />

      <ReportContents chaps={chaps} dn={dn} N={N} shown={shown} kick={KICK} execCount={exec.length} extra="What it means · data gaps and method"
        howTo={["The register is a snapshot published twice a year; recent months fill in with the next one.", "Sites under 36 kW only come as totals per area: in totals, not in yearly charts or lists."]}
        about={<p>The national register of production and storage sites (RTE with Enedis, EDF SEI and local grid operators; Licence Ouverte 2.0), Energy-Charts prices and generation for the France bidding zone (CC BY 4.0), and IGN boundaries. Processed by Wattlas.</p>} />

      <ExecSummary title={`${exec.length} things to know about France's build-out`} items={exec} asideTitle="France in numbers"
        aside={[
          ["Solar", gw(total("solar")?.mw ?? 0), `${int(total("solar")?.sites ?? 0)} sites + small totals`],
          ["Onshore wind", gw(total("wind_onshore")?.mw ?? 0), `${int(total("wind_onshore")?.sites ?? 0)} parks`],
          ["Offshore wind", gw(total("wind_offshore")?.mw ?? 0), `${int(total("wind_offshore")?.sites ?? 0)} sites`],
          ["Batteries", gw(total("storage")?.mw ?? 0), `${int(total("storage")?.sites ?? 0)} sites`],
          ["Nuclear", gw(total("nuclear")?.mw ?? 0), "for scale"],
          ["Snapshot", asOf, "twice a year"],
        ]} />

      <Exhibit n={N("buildout")} chapter={chapterFor("buildout")} kicker={KICK.buildout} source={SRC} title={b.title} note={`Capacity commissioned per year (single sites). ${late}`}
        sowhat={[
          b.record && "Momentum is on solar's side: the latest full year set a record.",
          `Onshore wind: ${bw.last ? `${gw(bw.rows.filter((r) => r.year === year - 1 && r.technology === "wind_onshore").reduce((t, r) => t + r.mw, 0))} in ${year - 1}` : "slower"}; offshore comes in large single steps as each farm connects.`,
          "Batteries are the fastest-growing line from a low base: grid services first, then shifting solar.",
        ]}>
        <PlotFigure deps={[b.rows]} render={b.render} />
      </Exhibit>

      {tg && (
        <Exhibit n={N("targets")} chapter={chapterFor("targets")} kicker={KICK.targets} source={tg.source.replace(/^Source: /, "")} title={tg.title} note="Installed capacity at year end (Energy-Charts) against the 2028 range of PPE2 (Décret 2020-456). PPE3 not shown until in force."
          sowhat={[
            tSolar && `Solar: ${tSolar.need > 0 ? `${tSolar.need.toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW a year closes the gap to the 2028 floor` : "already at or above the 2028 floor"}.`,
            tWind && `Onshore wind: ${tWind.need > 0 ? `${tWind.need.toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW a year needed` : "at or above the floor"}; permits and local acceptance are the bottleneck, not tenders.`,
            "Offshore depends on a few large farms; one delay moves the whole line.",
          ]}>
          <PlotFigure deps={["t"]} render={tg.render} />
        </Exhibit>
      )}

      <Exhibit n={N("months")} chapter={chapterFor("months")} kicker={KICK.months} source={SRC} title={`Solar ${gw(ys.now)} in Jan–${ys.monthName} ${year}, ${ys.now >= ys.before ? "up" : "down"} from ${gw(ys.before)} a year earlier`} note={`Capacity commissioned per month. ${late}`}
        sowhat={["Monthly lines are noisy for wind: one park moves a month.", "The last months before the snapshot will grow with the next one; compare like with like (same months, previous year)."]}>
        <PlotFigure deps={[mo.rows]} render={mo.render} />
      </Exhibit>

      {tt && (
        <Exhibit n={N("tprice")} chapter={chapterFor("tprice")} kicker={KICK.tprice} source="CRE synthesis reports per PPE2 tender period; compiled and hand-checked by Wattlas" title={tt.title} note="Capacity-weighted award price (reference price T of 20-year contracts for difference), by result date. Early rounds include participation bonuses; one recent ground-solar price is worked back from CRE's stated change (weighted average redacted)."
          sowhat={[
            tw && `Onshore wind: ${tw.award_price.toLocaleString("en-GB", { maximumFractionDigits: 1 })} €/MWh in round ${tw.period}, about 64 €/MWh in round 1 (2021) and close to 88 €/MWh at the 2024 peak.`,
            tsg && `Ground solar: ${tsg.award_price.toLocaleString("en-GB", { maximumFractionDigits: 1 })} €/MWh in round ${tsg.period}; a step down from the 79–82 €/MWh plateau as bids flooded in.`,
            tsr && `Rooftop and canopy solar pays a premium (${tsr.award_price.toLocaleString("en-GB", { maximumFractionDigits: 1 })} €/MWh) for smaller, costlier sites.`,
            "Under a contract for difference, the award is the revenue: lower clearing prices squeeze margins unless capex and financing costs fall too.",
          ]}>
          <PlotFigure deps={["tp"]} render={tt.priceRender} />
        </Exhibit>
      )}

      {tt && (
        <Exhibit n={N("tcomp")} chapter={chapterFor("tcomp")} kicker={KICK.tcomp} source="CRE synthesis reports per PPE2 tender period; compiled and hand-checked by Wattlas" title={tt.coverTitle} note="Capacity of valid bids (excluding duplicates and empty files) divided by the capacity called, per round."
          sowhat={[
            `${tt.under.length} of ${tt.rows.length} rounds awarded less than 95% of the volume called, mostly the 2022–23 wind and ground-solar rounds and many rooftop rounds.`,
            "High oversubscription is what pushed recent prices down: expect continued pressure on bid prices while pipelines stay full.",
            "Rooftop rounds now draw hundreds of small files; ground solar round 9 had over 700.",
          ]}>
          <PlotFigure deps={["tc"]} render={tt.coverRender} />
        </Exhibit>
      )}

      <Exhibit n={N("mapsolar")} chapter={chapterFor("mapsolar")} kicker={KICK.mapsolar} source={`${SRC}. ${FR_GEO_SOURCE}`} title={ms.title} note="MW per 1,000 km², mainland departments and Corsica; the register has no coordinates."
        sowhat={[`Leaders: ${ms.top.slice(0, 5).map((x) => `${x.name} (${gw(x.mw.solar ?? 0)})`).join(", ")}.`, "Sun and land drive solar south and south-west; grid capacity at the substation decides where the next park goes."]}>
        <PlotFigure height={0} deps={["s"]} render={ms.render} />
      </Exhibit>

      <Exhibit n={N("mapwind")} chapter={chapterFor("mapwind")} kicker={KICK.mapwind} source={`${SRC}. ${FR_GEO_SOURCE}`} title={mw.title} note="MW per 1,000 km², mainland departments and Corsica."
        sowhat={[`Leaders: ${mw.top.slice(0, 5).map((x) => `${x.name} (${gw(x.mw.wind_onshore ?? 0)})`).join(", ")}.`, "Wind clusters in the north and east (Hauts-de-France, Grand Est); where local resistance and radar limits bite, growth shifts to other regions and to repowering."]}>
        <PlotFigure height={0} deps={["w"]} render={mw.render} />
      </Exhibit>

      <Exhibit n={N("regions")} chapter={chapterFor("regions")} kicker={KICK.regions} source={SRC} title={rg.title} note="Installed capacity by region and technology, including overseas regions."
        sowhat={["Regional energy plans (SRADDET) and grid schemes (S3REnR) work at this level: the gap between regions shows where connection capacity will be contested."]}>
        <PlotFigure deps={["r"]} render={rg.render} />
      </Exhibit>

      <Exhibit n={N("sizes")} chapter={chapterFor("sizes")} kicker={KICK.sizes} source={SRC} title={sz.title} note="Share of dated capacity by site size; totals of sites under 36 kW excluded."
        sowhat={["Onshore wind parks are mostly 5–50 MW; there are no single-turbine rows like in Germany.", "Mid-size solar (0.1–1 MW) is large in France: roofs and car-park canopies under the feed-in scheme."]}>
        <PlotFigure deps={["z"]} render={sz.render} />
      </Exhibit>

      <Exhibit n={N("grid")} chapter={chapterFor("grid")} kicker={KICK.grid} source={SRC} title={`${Math.round(vt.mvShare("wind_onshore") * 100)}% of onshore wind and ${Math.round(vt.mvShare("solar") * 100)}% of solar connect at medium voltage`} note="Share of capacity by connection voltage: BT (low), HTA (medium, distribution), HTB (63 kV and above, transmission)."
        sowhat={["Medium voltage means Enedis and local distribution operators decide most connections; the substation (poste source) is the bottleneck to watch."]}>
        <PlotFigure deps={["v"]} render={vt.render} />
      </Exhibit>

      {sites.length > 0 && (
        <Exhibit n={N("sites")} chapter={chapterFor("sites")} kicker={KICK.sites} source={SRC} title={`${int(recent.length)} sites of ${d.sites.min_mw} MW and more went online since January ${year - 1}`} note="Newest 20 shown; the full list with CSV download is on the France pages (/fr, /fr/solar, /fr/wind). No names: the register withholds them and gives no operator."
          sowhat={["Owners are not in the register: match sites to tender winner lists and company reports to build a competitor view."]}>
          <SitesTable sites={sites.filter((s) => s.mw >= 5)} n={20} />
        </Exhibit>
      )}

      {yl && (
        <Exhibit n={N("yield")} chapter={chapterFor("yield")} kicker={KICK.yield} source={SRC} title={yl.title} note="Energy fed in over the last 12 months ÷ (capacity × 8,760 h), sites older than 18 months, capacity-weighted. Own consumption is not counted."
          sowhat={[`Wind ${Math.round(windCf * 100)}% on average, best ${yl.best.region}: a real yield map that Germany's register cannot give.`, "Use it to sanity-check yield assumptions in business cases by region."]}>
          <PlotFigure deps={["y"]} render={C.yields(d, ["solar", "wind_onshore"])!.render} />
        </Exhibit>
      )}

      {mk && (
        <Exhibit n={N("market")} chapter={chapterFor("market")} kicker={KICK.market} source={FR_MARKET_SOURCE.replace(/^Source: /, "")} title={mk.title} note={`Monthly volume-weighted day-ahead prices, last ${mk.months} months.`}
          sowhat={[`Solar ${Math.round(mk.rate("solar") * 100)}% and wind ${Math.round(mk.rate("wind") * 100)}% of baseload over 12 months.`, `${int(mk.negative)} negative-price hours: batteries and flexible demand earn from the spread; unhedged solar loses value at midday.`, "CRE contracts for difference shield winners; merchant tails and PPAs carry the capture risk."]}>
          <PlotFigure deps={["m"]} render={mk.render} />
        </Exhibit>
      )}


      {ops.length > 0 && (
        <Exhibit n={N("operators")} chapter={chapterFor("operators")} kicker={KICK.operators} source="Géorisques ICPE (wind farms); owners from the Annuaire des entreprises; capacity from the national register; analysis Wattlas" title={`${ops[0].group} operates the most onshore wind we can attribute: about ${Math.round(ops[0].mw_est).toLocaleString("en-GB")} MW; the top five hold ${Math.round((opsAll.slice(0, 5).reduce((a, g) => a + g.mw_est, 0) / Math.max(1, opsAll.reduce((a, g) => a + g.mw_est, 0))) * 100)}% of attributed capacity`} note="Operating wind farms in the permit register linked to their top legal-entity parent; capacity estimated from the register by commune (shared evenly where several farms operate in one commune)."
          sowhat={[`Leaders: ${ops.slice(0, 3).map((g) => `${g.group} (${Math.round(g.mw_est).toLocaleString("en-GB")} MW)`).join(", ")}; ${Math.round(((pl && pl.wind_farms?.with_group) || 0) * 100)}% of farms can be linked to a parent group, so smaller owners and funds are under-counted.`, "Operators with many farms past 15 years are natural repowering and acquisition targets."]}>
          <PlotFigure deps={[ops.length]} render={(width) => Plot.plot({ width, height: 24 * ops.length + 40, style: ax(), marginLeft: width < 520 ? 120 : 170, x: { label: "operating MW (estimate)", grid: true }, y: { label: null, domain: ops.map((g) => g.group) }, marks: [Plot.barX(ops, { y: "group", x: "mw_est", fill: frColor("wind_onshore"), tip: true }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      {deals.length > 0 && (
        <Exhibit n={N("deals")} chapter={chapterFor("deals")} kicker={KICK.deals} source="Company, adviser and trade-press releases as linked on the France players page; compiled by Wattlas" title={`${deals.length} public French deals since 2023, from single parks to whole platforms`} note="Hand-checked public announcements; a selection, not a complete list."
          sowhat={[`Exits: ${deals.filter((x) => x.flow === "exit").map((x) => x.seller).join(", ") || "–"}; entries: ${deals.filter((x) => x.flow === "entry").map((x) => x.buyer).join(", ") || "–"}.`, "Funds buy stakes in operating portfolios from utilities and public investors; utilities and IPPs buy developers and pipelines."]}>
          <ul className="grid gap-1 text-[13px] sm:grid-cols-2">{deals.slice().reverse().slice(0, 12).map((x) => <li key={x.id} className="rounded-[12px] border border-rule px-3 py-1.5"><b>{x.buyer}</b> ← {x.seller ?? "–"} <span className="text-ink-muted">· {x.date} · {x.mw ? `${x.mw} MW` : x.stage}</span></li>)}</ul>
        </Exhibit>
      )}

      {gProj.length > 0 && (
        <Exhibit n={N("devpipe")} chapter={chapterFor("devpipe")} kicker={KICK.devpipe} source="RTE via ODRÉ (projects in development, Licence Ouverte 2.0)" title={`${gw(gProj.reduce((a, b) => a + (b.mw ?? 0), 0))} of renewable projects are in development; ${gOrder[0]} leads`} note="Projects in the connection process by region and technology (transmission and distribution)."
          sowhat={["The development pipeline is several times the yearly build-out: grid connection, not project supply, sets the pace.", "Regions with the largest pipelines are where connection queues and S3REnR capacity get contested first."]}>
          <PlotFigure deps={[gProj.length]} render={(width) => Plot.plot({ width, height: 24 * gOrder.length + 50, style: ax(), marginLeft: width < 520 ? 140 : 180, x: { label: "GW", grid: true, tickFormat: (v: number) => (v / 1000).toLocaleString("en-GB") }, y: { label: null, domain: gOrder }, color: { domain: [...new Set(gProj.map((r) => r.technology))], range: [...new Set(gProj.map((r) => r.technology))].map(frGridTechColor), legend: true }, marks: [Plot.barX(gProj, Plot.groupY({ x: "sum" }, { y: "region", x: "mw", fill: "technology", tip: true })), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      {rep && (
        <Exhibit n={N("repower")} chapter={chapterFor("repower")} kicker={KICK.repower} source="National register (RTE/ODRÉ); analysis Wattlas" title={`${gw(rep.mw)} of onshore wind is ${pl ? pl.repower_years : 20} years or older: ${Math.round(rep.fleet_share * 100)}% of the fleet`} note="Wind sites by commissioning year, 20+ years before the register snapshot."
          sowhat={["The first feed-in contracts (15 years) have expired: these parks run on market prices or are being renewed.", `${rep.by_region[0]?.region ?? "The north"} holds the most old capacity.`]}>
          <PlotFigure deps={["rep"]} render={(width) => Plot.plot({ width, height: 24 * rep.by_region.length + 40, style: ax(), marginLeft: width < 520 ? 140 : 180, x: { label: "MW", grid: true }, y: { label: null, domain: rep.by_region.map((x) => x.region) }, marks: [Plot.barX(rep.by_region, { y: "region", x: "mw", fill: frColor("wind_onshore"), tip: true }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      {cons && cons.count > 0 && (
        <Exhibit n={N("constraints")} chapter={chapterFor("constraints")} kicker={KICK.constraints} source="RTE via ODRÉ (residual constraints 3–5 years, Licence Ouverte 2.0)" title={`RTE expects ${cons.count} transmission constraints within 3–5 years; ${cons.by_region[0]?.region} has the most`} note="Grid elements where RTE's outlook shows residual constraints after planned reinforcements."
          sowhat={["New generation behind these elements faces curtailment or slower connection.", "Check the searchable constraint list on the France grid page before committing to a site."]}>
          <PlotFigure deps={["cons"]} render={(width) => Plot.plot({ width, height: 24 * cons.by_region.length + 40, style: ax(), marginLeft: width < 520 ? 140 : 180, x: { label: "constraints", grid: true }, y: { label: null, domain: cons.by_region.map((x) => x.region) }, marks: [Plot.barX(cons.by_region, { y: "region", x: "n", fill: "#ef4444", tip: true }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      <Implications title="What it means"
        items={[
          ["Developers", `Solar ${b.record ? "momentum is strong" : "volume is steady"}; site where substations still have room. Wind growth runs through repowering and the west.`],
          ["Investors", "Real capacity factors by region are available: use them to test yield cases. Capture rates are falling, so price merchant tails conservatively."],
          ["Grid and storage", `${gw(total("storage")?.mw ?? 0)} batteries and rising; negative-price hours make the case for storage next to solar.`],
          ["Bidders", tw ? `Wind clears near ${Math.round(tw.award_price)} €/MWh and rounds are oversubscribed; price discipline decides who wins.` : "Watch the clearing prices per round."],
          ["Watch", "The next register snapshot (twice a year), CRE tender rounds and the PPE3 decree."],
        ]} />

      <Appendix title="Data gaps and method"
        notes={[
          "One row per site (a wind park, not a turbine): no turbine maker, model or hub height.",
          "No coordinates: maps work at department level; sites are listed by commune.",
          "No operator in the register: wind operators come from the permit register (ICPE) and the company directory; solar operators only through CRE winner lists.",
          "Sites under 36 kW only as totals per area (in totals, not in yearly charts or lists).",
          "Tender results and winner lists from CRE synthesis reports (hand-checked); winners are linked to register sites where commune and size match (a lower bound). Economics per round use Wattlas assumptions (see the France economics page).",
          "Snapshots twice a year: the last months before each snapshot are incomplete.",
          "Unit key: the EIC code where given, otherwise a stable hash of commune, technology, capacity and date.",
          "Targets: PPE2 (Décret 2020-456), 2028 range; installed capacity per year from Energy-Charts.",
        ]} />

      <BackPage />
    </article>
  );
}
