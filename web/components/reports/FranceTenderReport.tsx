"use client";

// French tender reports (wind; solar = ground-mounted, rooftop and neutral).
// Structured around what CRE discloses per round, not the German format:
// rounds and competition, prices and the contract for difference, land and
// projects, parent companies, community commitments, award to grid.
import { PlotFigure } from "@/components/explorer/PlotFigure";
import * as Plot from "@observablehq/plot";

import * as T from "@/components/fr/tenderCharts";
import { Loading } from "@/components/monitor/ui";
import { Appendix, BackPage, Exhibit, ExecSummary, Implications, MiniTable, ReportContents, ReportCover, day, int, numbering, type ChapterDef, type EditionInfo } from "@/components/reports/kit";
import { type FrEconomics, type FrTenderFamily, TENDER_COLOR, TENDER_LABEL, useFrJson, useFranceTenders } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

const SRC = "CRE synthesis reports per PPE2 tender period (prices, volumes, winner lists, parent companies); compiled and checked by Wattlas";
const n1 = (v: number) => v.toLocaleString("en-GB", { maximumFractionDigits: 1 });
const pc = (v: number) => `${Math.round(v * 100)}%`;

export type FrTenderKind = "wind" | "solar";

const CHAPTERS: Record<FrTenderKind, ChapterDef[]> = {
  wind: [
    { n: 1, title: "Rounds and competition", lead: "What CRE called, what was bid and what was awarded.", keys: ["competition"] },
    { n: 2, title: "Prices and the contract for difference", lead: "Award prices, their spread, and what the CfD means at today's market prices.", keys: ["prices", "cfd"] },
    { n: 3, title: "Parks and turbines", lead: "Park size, turbine size and makers as declared by winners.", keys: ["sizes", "turbines", "makers"] },
    { n: 4, title: "Who wins", lead: "Parent companies as reported by CRE, and groups recognisable from project-company names.", keys: ["parents", "groups"] },
    { n: 5, title: "Community and award to grid", lead: "CRE's bonus criteria, and which winners are already in the register.", keys: ["commitments", "built"] },
    { n: 6, title: "Project economics", lead: "What a representative project earns at each round's award price, and what it may cost.", keys: ["irr", "breakeven", "sens"] },
  ],
  solar: [
    { n: 1, title: "Rounds and competition", lead: "Ground-mounted, rooftop and technology-neutral rounds: volume, bids and awards.", keys: ["competition"] },
    { n: 2, title: "Prices and the contract for difference", lead: "Award prices by tender, their spread, and the CfD position at today's market prices.", keys: ["prices", "cfd"] },
    { n: 3, title: "Land and projects", lead: "Where parks may go under CRE's land-type rules, how big they are, and the reserved volume for small projects.", keys: ["landcount", "landprice", "sizes", "small", "neutral"] },
    { n: 4, title: "Who wins", lead: "Parent companies as reported by CRE, and groups recognisable from project-company names.", keys: ["parents", "parentsroof", "groups"] },
    { n: 5, title: "Community and award to grid", lead: "CRE's bonus criteria, and which winners are already in the register.", keys: ["commitments", "built"] },
    { n: 6, title: "Project economics", lead: "What a representative project earns at each round's award price, and what it may cost.", keys: ["irr", "breakeven", "sens"] },
  ],
};
const KICK: Record<string, string> = { irr: "Returns by round", breakeven: "Break-even capex", sens: "Sensitivities", competition: "Bids and awards", prices: "Award prices", cfd: "Contract for difference", sizes: "Project size", turbines: "Turbine size", makers: "Turbine makers", landcount: "Land type: awards", landprice: "Land type: prices", small: "Small projects", neutral: "Neutral rounds", parents: "Parent companies", parentsroof: "Rooftop parents", groups: "Groups by name", commitments: "Community", built: "Award to grid" };

export function FranceTenderReport({ kind, version, base = "/data", edition }: { kind: FrTenderKind; version: string; base?: string; edition?: EditionInfo }) {
  const t = useFranceTenders(version, base);
  const econ = useFrJson<FrEconomics>("economics.json", version, base);
  if (t === null || econ === null) return <Loading height={700} />;
  if (t === false) return <p className="py-10 text-ink-muted">French tender data is not in this edition. The live edition has it once the nightly run has built the French files.</p>;

  const fams: FrTenderFamily[] = kind === "wind" ? ["wind"] : ["solar_ground", "solar_roof", "neutral"];
  const lead: FrTenderFamily = fams[0];
  const c = T.competition(t, fams);
  const p = T.prices(t, fams);
  const cf = T.cfd(t, fams);
  const s = T.sizes(t, fams);
  const mk = kind === "wind" ? T.makers(t) : null;
  const land = kind === "solar" ? T.landType(t) : null;
  const nm = kind === "solar" ? T.neutralMix(t) : null;
  const pa = T.parents(t, [lead]);
  const par = kind === "solar" ? T.parents(t, ["solar_roof"]) : null;
  const g = T.groups(t, fams);
  const cm = T.commitments(t, [lead]);
  const b = T.built(t, fams);
  const rs = T.roundsOf(t, fams);
  const own = rs.filter((r) => r.family === lead);
  const last = own.at(-1)!;
  const awardedGw = rs.reduce((a, r) => a + r.awarded_mw, 0) / 1000;
  const sup = t.support.find((x) => x.family === lead);
  const shortBy = fams.map((f) => `${TENDER_LABEL[f].toLowerCase()} ${c.short.filter((r) => r.family === f).length} of ${rs.filter((r) => r.family === f).length}`).join(", ");
  const shortYears = [...new Set(c.short.map((r) => r.result_date.slice(0, 4)))].sort();

  const ef = econ ? econ.families.filter((x) => (kind === "wind" ? x.family === "wind" : x.family !== "wind")) : [];
  const e0 = ef[0];
  const eLast = e0?.rounds.at(-1);
  const pc1 = (v: number | null | undefined) => (v == null ? "–" : `${(v * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`);
  const ax = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
  const has: Record<string, boolean> = { irr: !!e0, breakeven: !!e0, sens: !!e0, cfd: !!cf, turbines: kind === "wind" && s.hasTurb, makers: !!mk, landcount: !!land?.hasCounts, landprice: !!land?.hasPrice, small: true, neutral: !!nm, parents: !!pa, parentsroof: !!par, groups: !!g, commitments: !!cm };
  const { shown, chaps, dn, N, chapterFor } = numbering(CHAPTERS[kind], has, [1, 2, 3, 4, 5]) // economics: /fr/economics, not the tender report;

  const exec = [
    { h: c.title, t: `${rs.length} rounds since 2021, ${n1(awardedGw)} GW awarded. Short rounds: ${shortBy}${shortYears.length ? ` (${shortYears[0]}–${shortYears.at(-1)})` : ""}.`, ex: N("competition") },
    { h: p.title, t: `Bid average ${last.bids_price ? `${n1(last.bids_price)} €/MWh` : "not published"}; prices fell as competition returned.`, ex: N("prices") },
    cf && sup && { h: cf.title, t: `Award ${n1(sup.award_price)} €/MWh vs ${n1(sup.capture_12m ?? 0)} €/MWh captured over 12 months. The CfD works both ways.`, ex: N("cfd") },
    e0 && eLast && { h: `${e0.label} round ${eLast.period} returns about ${pc1(eLast.irr)} on our assumptions`, t: `Break-even capex ${eLast.breakeven_capex.toLocaleString("en-GB")} €/kW at a ${pc1(e0.assumptions.hurdle as number)} hurdle; assumed ${Number(e0.assumptions.capex_eur_kw).toLocaleString("en-GB")} €/kW.`, ex: N("irr") },
    land && { h: land.title, t: `Degraded land (cas 3) took ${pc(land.degradedShare)} of ground-solar awards in the rounds CRE breaks down; agricultural land is capped per round.`, ex: N("landprice") || N("landcount") },
    { h: s.title, t: kind === "wind" ? "Bigger turbines, fewer per park: the unit size of winners keeps rising." : "Small projects keep a fixed share thanks to the reserved volume.", ex: N("sizes") },
    mk && { h: mk.title, t: "Declared, not binding; two makers dominate French onshore.", ex: N("makers") },
    pa && { h: pa.title, t: "CRE reports parent companies per round; concentration varies a lot from round to round.", ex: N("parents") },
    cm && { h: cm.title, t: "Community financing earns bonus points; shared governance is rare.", ex: N("commitments") },
    { h: b.title, t: "Found by commune and size, or a unique size; a lower bound because most project names carry no place.", ex: N("built") },
  ].filter((e): e is { h: string; t: string; ex: number } => !!e && e.ex > 0);

  const cover = kind === "wind" ? { kicker: "Onshore wind tenders · France", title: "The French wind tender, decoded.", scene: "france-tenders:wind" } : { kicker: "Solar tenders · France", title: "The French solar tenders, decoded.", scene: "france-tenders:solar" };

  return (
    <article className="report mx-auto max-w-5xl xl:max-w-none">
      <ReportCover kicker={cover.kicker} title={cover.title} headline={p.title} scene={cover.scene} edition={edition}
        text={`${kind === "wind" ? "Every PPE2 onshore wind round" : "Every PPE2 ground-mounted, rooftop and technology-neutral round"} of the energy regulator CRE since 2021, built on what CRE discloses: volumes, bids, awards and prices, ${kind === "wind" ? "park and turbine size, makers" : "land type, project size and the reserved small-project volume"}, parent companies, community commitments and what is built. ${shown.size} exhibits.`}
        stats={[["Rounds", int(rs.length)], ["Awarded", `${n1(awardedGw)} GW`], [`Latest award (${TENDER_LABEL[lead]})`, `${n1(last.award_price)} €/MWh`]]}
        footer={`CRE synthesis reports and winner lists; national register (RTE/ODRÉ) · Latest result ${day(t.as_of)}`} />

      <ReportContents chaps={chaps} dn={dn} N={N} shown={shown} kick={KICK} execCount={exec.length} extra="What it means · all rounds · method"
        howTo={["Prices are capacity-weighted award prices (reference price T of 20-year CfDs); individual bids are confidential.", "Parent companies come from CRE's reports; groups by name are a partial, Wattlas view."]}
        about={<p>The synthesis report CRE publishes for each tender period (volumes, prices, winner lists, parent companies, technical and community criteria), the national register of production sites (RTE, ODRÉ; Licence Ouverte 2.0) and Energy-Charts market prices (CC BY 4.0). Compiled and checked by Wattlas.</p>} />

      <ExecSummary title={`${exec.length} things to know about the French ${kind === "wind" ? "wind" : "solar"} tenders`} items={exec} asideTitle="In numbers"
        aside={[
          ["Rounds", int(rs.length), "since 2021"],
          ["Awarded", `${n1(awardedGw)} GW`, `${int(rs.reduce((a, r) => a + r.awards, 0))} projects`],
          ["Latest award", `${n1(last.award_price)} €/MWh`, `${TENDER_LABEL[lead]} round ${last.period}`],
          ["Bids ÷ volume", c.cover ? `${c.cover.toFixed(1)}×` : "–", `round ${last.period}`],
          ["Found built", `${int(b.matched.length)}`, "projects, lower bound"],
          ["Short rounds", `${c.short.length} of ${rs.length}`, "under 95% filled"],
        ]} />

      <Exhibit n={N("competition")} chapter={chapterFor("competition")} kicker={KICK.competition} source={SRC} title={c.title} note="Capacity bid (grey) and awarded (green) per round; tick = volume called. W = wind, G = ground-mounted, R = rooftop, N = neutral."
        sowhat={[`Rounds that fell short of the volume: ${shortBy}.`, "Oversubscription now pushes prices down: margins depend on bidding discipline.", "Volumes per period are set by the cahier des charges; watch PPE3 for the next schedule."]}>
        <PlotFigure deps={[kind, "c"]} render={c.render} />
      </Exhibit>

      <Exhibit n={N("prices")} chapter={chapterFor("prices")} kicker={KICK.prices} source={SRC} title={p.title} note="Capacity-weighted award price per round; × = bid average; band = middle half of winning bids where CRE publishes it. Early rounds include participation bonuses; one ground-solar price is worked back from CRE's stated change."
        sowhat={["The award price is the revenue for 20 years: it sets the business case directly.", "The spread among winners is narrow; small cost advantages decide who wins.", kind === "solar" ? "Rooftop pays a premium for smaller, costlier sites; ground solar has fallen fastest." : "Wind prices plateaued near 88 €/MWh in 2024 and have fallen since."]}>
        <PlotFigure deps={[kind, "p"]} render={p.render} />
      </Exhibit>

      {cf && (
        <Exhibit n={N("cfd")} chapter={chapterFor("cfd")} kicker={KICK.cfd} source={`${SRC}; capture prices Energy-Charts`} title={cf.title} note="Latest award price minus the volume-weighted market price of the last 12 months. Positive: the state tops up; negative: the producer pays back."
          sowhat={["The French complément de rémunération is two-sided: winners give back revenue above the award price.", "Low award prices plus high market prices mean the scheme currently earns money on new projects.", "For investors the CfD removes price risk, not volume risk; negative-price hours get no payment."]}>
          <PlotFigure deps={[kind, "cf"]} render={cf.render} />
        </Exhibit>
      )}


      {land?.hasCounts && (
        <Exhibit n={N("landcount")} chapter={chapterFor("landcount")} kicker={KICK.landcount} source={SRC} title={`Degraded land takes ${pc(land.degradedShare)} of ground-solar awards`} note="Awards by land type per round as reported by CRE (ground-mounted and neutral solar)."
          sowhat={["Cas 3 (degraded land: former quarries, landfills, industrial sites) earns scoring points and dominates awards.", "Agricultural land (cas 2 bis) is capped per round but wins cheaply where allowed.", "Site sourcing on degraded land is the key development skill in France."]}>
          <PlotFigure deps={[kind, "lc"]} render={land.countRender} />
        </Exhibit>
      )}

      {land?.hasPrice && (
        <Exhibit n={N("landprice")} chapter={chapterFor("landprice")} kicker={KICK.landprice} source={SRC} title={land.title} note="Capacity-weighted award price by land type, ground-mounted solar rounds where CRE publishes it."
          sowhat={["Degraded land costs more to build (preparation, constraints) and clears higher.", "Agricultural projects are the cheapest, which is why they are capped."]}>
          <PlotFigure deps={[kind, "lp"]} render={land.priceRender} />
        </Exhibit>
      )}

      <Exhibit n={N("sizes")} chapter={chapterFor("sizes")} kicker={KICK.sizes} source={SRC} title={s.title} note="Median awarded project per round, from CRE's winner lists."
        sowhat={[kind === "wind" ? `French wind parks are small: ${n1(s.last.details.avg_turbines ?? 4)} turbines on average in round ${s.last.period}.` : "Rooftop awards are shrinking towards the 1 MWc threshold as small projects flood in.", "Size limits in the cahier des charges shape the market more than economics."]}>
        <PlotFigure deps={[kind, "s"]} render={s.render} />
      </Exhibit>

      {kind === "wind" && s.hasTurb && (
        <Exhibit n={N("turbines")} chapter={chapterFor("turbines")} kicker={KICK.turbines} source={SRC} title={`Turbines get bigger: ${n1(s.last.details.turbine_mw ?? 0)} MW per turbine in round ${s.last.period}`} note="Average unit capacity of winning projects, weighted by number of turbines (CRE)."
          sowhat={["Height constraints (radar, aviation) and local acceptance keep French turbines smaller than German ones.", "Repowering with larger turbines is the main lever on saturated sites."]}>
          <PlotFigure deps={[kind, "t"]} render={s.turbRender} />
        </Exhibit>
      )}

      {mk && (
        <Exhibit n={N("makers")} chapter={chapterFor("makers")} kicker={KICK.makers} source={SRC} title={mk.title} note={`Declared maker by share of awarded capacity (not binding). ${mk.tops.join("; ")}.`}
          sowhat={["Two-maker market: Vestas and Nordex; Enercon and Siemens Gamesa marginal.", "Local content is declared but not scored."]}>
          <PlotFigure deps={[kind, "m"]} render={mk.render} />
        </Exhibit>
      )}

      {kind === "solar" && (
        <Exhibit n={N("small")} chapter={chapterFor("small")} kicker={KICK.small} source={SRC} title={`Small projects keep their slot: ${pc(own.at(-1)?.small_share ?? 0)} of awarded ground-solar capacity in round ${last.period}`} note="Share of awarded MW in projects under 5 MWc (ground, neutral) or 1 MWc (rooftop); CRE reserves volume for them each round."
          sowhat={["The reserved volume protects small developers and local players.", "Rooftop round 12 went mostly to sub-MW projects."]}>
          <PlotFigure deps={[kind, "sm"]} render={s.smallRender} />
        </Exhibit>
      )}
      {kind === "wind" && (
        <Exhibit n={N("small")} chapter={chapterFor("small")} kicker={KICK.small} source={SRC} title={`Parks under 12 MW: ${pc(last.small_share ?? 0)} of awarded capacity in round ${last.period}`} note="Share of awarded MW in parks under 12 MW."
          sowhat={["Small extensions and repowerings fill part of each round."]}>
          <PlotFigure deps={[kind, "sm"]} render={s.smallRender} />
        </Exhibit>
      )}

      {nm && (
        <Exhibit n={N("neutral")} chapter={chapterFor("neutral")} kicker={KICK.neutral} source={SRC} title={nm.title} note="Share of awarded capacity by technology in the technology-neutral tender."
          sowhat={["When wind and solar compete head-on, solar wins on price.", "The neutral tender is effectively a second ground-solar window."]}>
          <PlotFigure deps={[kind, "n"]} render={nm.render} />
        </Exhibit>
      )}

      {pa && (
        <Exhibit n={N("parents")} chapter={chapterFor("parents")} kicker={KICK.parents} source={SRC} title={pa.title} note="Parent companies (sociétés mères) as reported by CRE, share of awarded capacity, latest round with figures in the text or vector charts."
          sowhat={[`Recent rounds: ${pa.history.slice(-3).map((h) => `${h.round}: ${h.top.slice(0, 3).map(([n, s]) => `${n} ${s}%`).join(", ")}`).join(" · ")}.`, "Utilities (EDF, Engie, TotalEnergies, CNR) compete with independents and funds; no one dominates across rounds."]}>
          <PlotFigure deps={[kind, "pa"]} render={pa.render} />
        </Exhibit>
      )}

      {par && (
        <Exhibit n={N("parentsroof")} chapter={chapterFor("parentsroof")} kicker={KICK.parentsroof} source={SRC} title={par.title} note="Rooftop tender, parent companies as reported by CRE."
          sowhat={["Rooftop is a different player set: specialists (GreenYellow, JLT Invest, Arkolia, Urbasolar) rather than utilities."]}>
          <PlotFigure deps={[kind, "par"]} render={par.render} />
        </Exhibit>
      )}

      {g && (
        <Exhibit n={N("groups")} chapter={chapterFor("groups")} kicker={KICK.groups} source={SRC} title={g.title} note="Groups recognisable from project-company names in CRE's winner lists; a partial view (most SPVs are named after the site)."
          sowhat={["Use CRE's parent shares for market shares; use names to follow specific players' projects."]}>
          <PlotFigure deps={[kind, "g"]} render={g.render} />
        </Exhibit>
      )}

      {cm && (
        <Exhibit n={N("commitments")} chapter={chapterFor("commitments")} kicker={KICK.commitments} source={SRC} title={cm.title} note="Share of winning files committing to community financing or shared governance (bonus points in CRE's scoring)."
          sowhat={["Community financing is a cheap way to gain points; expect it in most competitive bids.", "Shared governance (local stakeholders with real votes) stays marginal."]}>
          <PlotFigure deps={[kind, "cm"]} render={cm.render} />
        </Exhibit>
      )}

      <Exhibit n={N("built")} chapter={chapterFor("built")} kicker={KICK.built} source={`${SRC}; national register (RTE/ODRÉ)`} title={b.title} note="Awarded projects linked to a register site by commune and size, or by a unique exact size commissioned after the award. A lower bound."
        sowhat={["The register gives no tender ID: a direct link between award and commissioning is not published.", "Recent rounds are still in construction; watch the next register snapshots."]}>
        <PlotFigure deps={[kind, "b"]} render={b.render} />
      </Exhibit>

      {e0 && eLast && (
        <Exhibit n={N("irr")} chapter={chapterFor("irr")} kicker={KICK.irr} source="CRE award prices; capacity factors from the national register; costs, tail prices and hurdles are Wattlas assumptions; model Wattlas" title={`${e0.label}: round ${eLast.period} returns about ${pc1(eLast.irr)} against a ${pc1(e0.assumptions.hurdle as number)} hurdle`} note={`Representative project per round: award price for ${e0.assumptions.cfd_years} years, then ${e0.assumptions.tail_price_eur_mwh} €/MWh (2026 money) to year ${e0.assumptions.life_years}; capex ${e0.assumptions.capex_eur_kw} €/kW; capacity factor ${pc1(e0.capacity_factor)}. Pre-tax, nominal, unlevered.`}
          sowhat={["Falling award prices cut returns faster than costs have fallen.", "With a two-sided CfD, the return is set at bid time: cost discipline and yield decide it.", "Assumptions are shown in full on the France economics page; change them to test your own case."]}>
          <PlotFigure deps={[kind, "irr"]} render={(width) => Plot.plot({ width, height: 260, style: ax(), x: { label: null }, y: { label: "project IRR", tickFormat: "%", grid: true }, color: { domain: ef.map((x) => x.label), range: ef.map((x) => TENDER_COLOR(x.family)), legend: ef.length > 1 }, marks: [Plot.ruleY([e0.assumptions.hurdle as number], { stroke: "currentColor", strokeDasharray: "4,3" }), ...ef.map((x) => Plot.line(x.rounds, { x: (r) => new Date(`${r.result_date}T00:00:00`), y: "irr", stroke: TENDER_COLOR(x.family), strokeWidth: 2.5 })), ...ef.map((x) => Plot.dot(x.rounds, { x: (r) => new Date(`${r.result_date}T00:00:00`), y: "irr", fill: TENDER_COLOR(x.family), r: 3.5, tip: true, title: (r) => `${x.label} round ${r.period}: ${r.award_price} €/MWh → ${pc1(r.irr)}` }))] })} />
        </Exhibit>
      )}

      {e0 && eLast && (
        <Exhibit n={N("breakeven")} chapter={chapterFor("breakeven")} kicker={KICK.breakeven} source="Wattlas model on CRE award prices" title={`To earn the hurdle at round ${eLast.period}'s price, capex must stay under ${eLast.breakeven_capex.toLocaleString("en-GB")} €/kW`} note="Highest capex per kW at which the representative project still earns the hurdle rate, per round."
          sowhat={["Where break-even capex falls below typical costs, winners must have cheaper sites, better yield or cheaper capital.", "Rising break-even capex in 2023–24 rounds created room; the latest rounds have squeezed it."]}>
          <PlotFigure deps={[kind, "be"]} render={(width) => Plot.plot({ width, height: 240, style: ax(), x: { label: null, domain: e0.rounds.map((r) => `R${r.period}`) }, y: { label: "€/kW", grid: true }, marks: [Plot.ruleY([e0.assumptions.capex_eur_kw as number], { stroke: "#94a3b8", strokeDasharray: "4,3" }), Plot.barY(e0.rounds, { x: (r) => `R${r.period}`, y: "breakeven_capex", fill: TENDER_COLOR(e0.family), tip: true })] })} />
        </Exhibit>
      )}

      {e0 && (
        <Exhibit n={N("sens")} chapter={chapterFor("sens")} kicker={KICK.sens} source="Wattlas model" title={`Yield and the price after the CfD move returns most`} note={`Change in project IRR for ${e0.label.toLowerCase()} round ${eLast?.period}.`}
          sowhat={["A 10 % yield miss costs more than a 10 % capex overrun.", "The merchant years after the CfD matter: 10–20 of the project's years are unhedged."]}>
          <PlotFigure deps={[kind, "se"]} render={(width) => Plot.plot({ width, height: 30 * e0.sensitivities.length + 40, style: ax(), marginLeft: 150, x: { label: "change in IRR (pp)", grid: true, tickFormat: (v: number) => (v * 100).toFixed(1) }, y: { label: null, domain: e0.sensitivities.map((x) => x.case) }, marks: [Plot.barX(e0.sensitivities.filter((x) => x.delta != null), { y: "case", x: "delta", fill: (x) => ((x.delta ?? 0) >= 0 ? cssVar("--accent") : "#ef4444"), tip: true }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      <Implications title="What it means"
        items={[
          ["Bidders", `Clearing near ${n1(last.award_price)} €/MWh with ${c.cover ? `${c.cover.toFixed(1)}×` : "high"} oversubscription: cost position and site quality decide.`],
          ["Investors", "Two-sided CfDs remove price risk; at current market prices new winners pay back. Underwrite volume and negative-price risk."],
          ["Developers", kind === "solar" ? "Degraded land and small reserved volumes are where the points are; agricultural sites are capped." : "Permits, turbine height limits and local acceptance are the bottleneck, not tender volume."],
          ["Watch", "PPE3 volumes and calendar, CRE's next periods and the register snapshots for build-out."],
        ]} />

      <Appendix title="All rounds"
        notes={["Source per round: CRE synthesis report (linked on wattlas /fr/tenders).", "Awarded MW and prices from CRE's summary tables; winner lists parsed and checked against the awarded total.", "Groups by name: Wattlas attribution from SPV names; parent shares: CRE.", "Award to grid: commune+size or unique-size match against the national register; a lower bound."]}>
        <MiniTable head={["Tender", "Round", "Result", "Volume MW", "Bids MW", "Awarded MW", "Awards", "€/MWh"]} right={[3, 4, 5, 6, 7]}
          rows={[...rs].reverse().map((r) => [TENDER_LABEL[r.family], r.period, r.result_date, int(r.volume_mw), r.bids_mw == null ? "–" : int(r.bids_mw), int(r.awarded_mw), r.awards, r.award_price.toFixed(2)])} />
      </Appendix>

      <BackPage />
    </article>
  );
}
