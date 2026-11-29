"use client";

// Data centres (contract v1.16): datacentres/sites.json, siting.json, economics.json.
import * as Plot from "@observablehq/plot";
import { useEffect, useMemo, useState } from "react";

import { DotMap } from "@/components/costs/DotMap";
import { PlotFigure } from "@/components/explorer/PlotFigure";
import { Loading, Section, Segmented, Stat } from "@/components/monitor/ui";
import { cssVar } from "@/lib/theme";

interface Src { id: string; name: string; url: string }
interface Site { id: string; name: string | null; operator: string | null; town: string | null; state: string | null; lat: number; lon: number; status: "operating" | "construction" | "planned"; it_mw: number | null; invest_eur_bn: number | null; year: number | null; source: string; confidence: "announced" | "osm"; note: string | null }
interface StateRow { state: string; mw_2026: number; mw_2025: number; construction_mw: number }
interface Nat { metric: string; year: number; value: number; source: string; note: string | null }
interface SitesFile { as_of: string; sources: Src[]; osm_note: string; sites: Site[]; by_state: StateRow[]; national: Nat[]; totals: { announced_mw: number; osm_sites: number; state_mw_2026: number; state_construction_mw: number } }
type Factor = "grid" | "fibre" | "water" | "green" | "heat" | "cluster";
const FACTORS: Factor[] = ["grid", "fibre", "water", "green", "heat", "cluster"];
interface District { key: string; name: string; lon: number; lat: number; substation_km: number | null; ixp_km: number; ixp: string; frankfurt_km: number; river_km: number; mid_river_km: number; renewables_mw_km2: number; people_km2: number | null; dc_sites_30km: number; score: number; [k: `s_${string}`]: number }
interface SitingFile { as_of: string; weights: Record<Factor, number>; labels: Record<Factor, string>; method: string; districts: District[] }
interface Need { item: string; label: string; unit: string; low: number; mid: number; high: number; source: string; note: string }
interface Econ {
  as_of: string;
  sources: Src[];
  needs_per_mw: Need[];
  capex: { basis: string; rows: { component: string; low: number; high: number; unit: string; source: string; note: string | null }[]; announced: { project: string; operator: string; eur_bn: number; mw: number; eur_m_per_mw: number; source: string }[]; usd_per_eur: number };
  opex: { rows: { component: string; low: number; high: number; unit: string; source: string; note: string | null }[]; electricity_eur_mwh: number[]; electricity_note: string; electricity_eur_m_per_mw: number[] };
  permits: { step: string; law: string; authority: string; months: string; note: string }[];
  workforce: { phase: string; text: string; source: string }[];
}

const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "12px", color: cssVar("--ink-muted") } });
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const n0 = (v: number) => Math.round(v).toLocaleString("en-GB");
const gw = (mw: number) => (mw >= 1000 ? `${(mw / 1000).toFixed(1)} GW` : `${n0(mw)} MW`);
const STATUS_LABEL = { operating: "Operating", construction: "Under construction", planned: "Planned" };

export function DataCentres({ version }: { version: string }) {
  const [s, setS] = useState<SitesFile | null>(null);
  const [si, setSi] = useState<SitingFile | null>(null);
  const [e, setE] = useState<Econ | null>(null);
  const [geo, setGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [w, setW] = useState<Record<Factor, number> | null>(null);
  const [scope, setScope] = useState<"all" | "outside">("all");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const j = (p: string) => fetch(`/data/${p}?v=${version}`).then((r) => r.json());
    Promise.all([j("datacentres/sites.json"), j("datacentres/siting.json"), j("datacentres/economics.json"), j("boundaries/states.geojson")])
      .then(([a, b, c, g]) => { setS(a); setSi(b); setE(c); setGeo(g); setW(b.weights); })
      .catch(() => setFailed(true));
  }, [version]);
  const ranked = useMemo(() => {
    if (!si || !w) return [];
    const tot = FACTORS.reduce((a, k) => a + w[k], 0) || 1;
    return si.districts
      .map((d) => ({ ...d, total: Math.round(FACTORS.reduce((a, k) => a + (d[`s_${k}`] ?? 0) * w[k], 0) / tot) }))
      .filter((d) => scope === "all" || (d.people_km2 ?? 0) < 1000)
      .sort((a, b) => b.total - a.total);
  }, [si, w, scope]);
  if (failed) return <p className="pb-10 text-ink-muted">The data-centre files are not available yet.</p>;
  if (!s || !si || !e || !geo || !w) return <Loading height={480} />;

  const asOf = day(s.as_of);
  const allSrc = [...s.sources, ...e.sources];
  const src = (ids: string[], extra?: string) => (
    <>
      Sources:{" "}
      {ids.map((id, i) => {
        const x = allSrc.find((y) => y.id === id);
        return x ? (
          <span key={id}>
            {i > 0 && "; "}
            <a href={x.url} className="underline decoration-rule underline-offset-2" target="_blank" rel="noreferrer">{x.name}</a>
          </span>
        ) : null;
      })}
      {extra ? `; ${extra}` : ""}. Compiled by Wattlas, as of {asOf}.
    </>
  );
  const nat = (m: string, y: number) => s.national.find((x) => x.metric === m && x.year === y)?.value;
  const states = [...s.by_state].sort((a, b) => b.mw_2026 + b.construction_mw - (a.mw_2026 + a.construction_mw));
  const bb = s.by_state.find((x) => x.state === "Brandenburg")!;
  const he = s.by_state.find((x) => x.state === "Hessen")!;
  const announced = s.sites.filter((x) => x.confidence === "announced");
  const statusColor = { operating: cssVar("--ink"), construction: cssVar("--accent"), planned: cssVar("--tech-solar") };
  const dots = [
    ...s.sites.filter((x) => x.confidence === "osm").map((x) => ({ lon: x.lon, lat: x.lat, color: cssVar("--ink-muted"), r: 2.2 })),
    ...announced.map((x) => ({ lon: x.lon, lat: x.lat, color: statusColor[x.status], r: Math.max(5, Math.sqrt(x.it_mw ?? 100) * 0.55), ring: x.status === "planned" })),
  ];
  const stateBars = states.flatMap((r) => [
    { state: r.state, kind: "Operating 2026", mw: r.mw_2026 },
    { state: r.state, kind: "Under construction", mw: r.construction_mw },
  ]);
  const cap = [2026, 2030, 2035].map((y) => ({ year: y, mw: nat("it_capacity_mw", y)! }));
  const elec = [
    { year: 2026, lo: nat("electricity_twh", 2026)!, hi: nat("electricity_twh", 2026)!, label: "Bitkom" },
    { year: 2030, lo: nat("electricity_twh_low", 2030)!, hi: nat("electricity_twh_high", 2030)!, label: "Bitkom" },
    { year: 2035, lo: nat("electricity_twh_low", 2035)!, hi: nat("electricity_twh_high", 2035)!, label: "Bitkom" },
    { year: 2037, lo: nat("nep_demand_twh_low", 2037)!, hi: nat("nep_demand_twh_high", 2037)!, label: "NEP A–C" },
  ];
  const custom = FACTORS.some((k) => w[k] !== si.weights[k]);
  const top = ranked.slice(0, 15);
  const maxScore = ranked[0]?.total ?? 100;
  const scoreDots = ranked.map((d) => {
    const t = Math.max(0, (d.total - 30) / Math.max(1, maxScore - 30));
    return { lon: d.lon, lat: d.lat, color: `rgba(14,159,110,${(0.12 + 0.88 * t * t).toFixed(2)})`, r: 2 + 6 * t * t };
  });
  const need = (i: string) => e.needs_per_mw.find((x) => x.item === i)!;

  return (
    <>
      <Section
        id="where"
        eyebrow="Where they are"
        title={`Germany runs ${gw(s.totals.state_mw_2026)} of data centres and builds ${gw(s.totals.state_construction_mw)} more; Brandenburg (${gw(bb.construction_mw)}) is catching up with Hesse`}
        subtitle="IT connection capacity by state (Bitkom/Borderstep), mapped data centres from OpenStreetMap, and the largest announced projects."
        asOf={asOf}
        source={src(["bitkom26", "osm", "drweb", "bz_luebbenau", "bz_rostock", "rackwitz", "aws_bb"], s.osm_note)}
        takeaways={[
          `Hesse (Frankfurt) has ${gw(he.mw_2026)}, more than a third of the total, with ${gw(he.construction_mw)} under construction; grid connections for large sites there can take up to ${nat("frankfurt_connection_years", 2026)} years (JLL).`,
          `New clusters form where power and land are available: Brandenburg (${gw(bb.construction_mw)} under construction), Rhineland-Palatinate (NTT Nierstein), the Rhenish mining area (Microsoft) and former lignite sites (Lübbenau).`,
          `The official register lists ${nat("register_sites", 2026)} sites so far; ${nat("register_green_power_pct", 2026)} % of them cover their power with renewables on paper.`,
        ]}
        caveats={["Project capacities are as announced (IT or grid connection, see each note); coordinates are towns, not plots.", "OpenStreetMap is incomplete and has no capacities; it shows where known sites cluster."]}
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Operating (IT capacity)" value={gw(s.totals.state_mw_2026)} sub="2026, all states" />
          <Stat label="Under construction" value={gw(s.totals.state_construction_mw)} sub="by state, Bitkom" swatch={cssVar("--accent")} />
          <Stat label="Electricity use" value={`${nat("electricity_twh", 2026)} TWh`} sub={`2026 · ${nat("electricity_twh_low", 2030)}–${nat("electricity_twh_high", 2030)} TWh in 2030`} />
          <Stat label="AI and HPC share" value={`${nat("ai_share_pct", 2026)} %`} sub={`${nat("ai_share_pct", 2030)} % in 2030, ${nat("ai_share_pct", 2035)} % in 2035`} />
        </div>
        <div className="mt-8 grid gap-8 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0">
            <DotMap geo={geo} dots={dots} label="Map of data centres in Germany: small grey dots are mapped sites from OpenStreetMap; large dots are announced projects, by status and size." />
            <p className="mt-2 text-xs text-ink-muted">Grey: mapped sites (OSM) · black: operating · green: under construction · amber ring: planned · size: announced MW</p>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">IT capacity by state (MW)</p>
            <PlotFigure
              deps={[s]}
              render={(width) =>
                Plot.plot({
                  width,
                  height: 420,
                  marginLeft: 150,
                  ...axis(),
                  x: { label: null, grid: true },
                  y: { label: null, domain: states.map((x) => x.state) },
                  color: { domain: ["Operating 2026", "Under construction"], range: [cssVar("--brand"), cssVar("--accent")] },
                  marks: [Plot.barX(stateBars, { y: "state", x: "mw", fill: "kind", tip: true }), Plot.ruleX([0])],
                })
              }
            />
            <p className="mt-1 text-xs text-ink-muted">Dark: operating 2026 · green: under construction</p>
          </div>
        </div>
        <div className="mt-8">
          <p className="mb-2 text-sm font-semibold">Largest announced projects</p>
          <div className="overflow-x-auto">
            <table className="figures w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs text-ink-muted"><tr><th className="py-1.5 pr-3 font-medium">Project</th><th className="py-1.5 pr-3 font-medium">Where</th><th className="py-1.5 pr-3 font-medium">Status</th><th className="py-1.5 pr-3 font-medium">MW</th><th className="py-1.5 font-medium">Invest</th></tr></thead>
              <tbody>
                {[...announced].sort((a, b) => (b.it_mw ?? 0) - (a.it_mw ?? 0)).map((x) => (
                  <tr key={x.id} className="border-t border-rule align-top">
                    <td className="py-1.5 pr-3"><span className="font-semibold">{x.operator}</span><span className="block text-xs text-ink-muted">{x.name}</span></td>
                    <td className="py-1.5 pr-3">{x.town}<span className="block text-xs text-ink-muted">{x.state}</span></td>
                    <td className="py-1.5 pr-3">{STATUS_LABEL[x.status]}{x.year ? ` · ${x.year}` : ""}</td>
                    <td className="py-1.5 pr-3">{x.it_mw ? n0(x.it_mw) : "–"}</td>
                    <td className="py-1.5">{x.invest_eur_bn ? `€${x.invest_eur_bn} bn` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      <Section
        id="growth"
        eyebrow="Growth and power demand"
        title={`Capacity grows from ${gw(cap[0].mw)} to ${gw(cap[1].mw)} by 2030 on trend, short of the government's ${gw(nat("government_goal_mw", 2030) ?? 0)}; the grid plan prepares for up to ${nat("nep_demand_twh_high", 2037)} TWh by 2037`}
        subtitle="IT capacity (Bitkom trend forecast) and electricity demand: Bitkom forecast ranges and the grid development plan's assumptions."
        asOf={asOf}
        source={src(["bitkom26", "nep"])}
        takeaways={[
          `Electricity: ${nat("electricity_twh", 2026)} TWh in 2026, ${nat("electricity_twh_low", 2030)}–${nat("electricity_twh_high", 2030)} TWh in 2030 and ${nat("electricity_twh_low", 2035)}–${nat("electricity_twh_high", 2035)} TWh in 2035 (Bitkom).`,
          `The grid plan assumes ${nat("nep_demand_twh_low", 2037)}–${nat("nep_demand_twh_high", 2037)} TWh by 2037 because operators have requested far more connections than will likely be built.`,
          `Investment in 2026: €${nat("invest_buildings_eur_bn", 2026)} bn in buildings and €${nat("invest_it_eur_bn", 2026)} bn in IT hardware: the servers cost three times the buildings.`,
        ]}
      >
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">IT capacity (MW)</p>
            <PlotFigure deps={[s]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 48, ...axis(), x: { type: "band", label: null }, y: { label: null, grid: true }, marks: [Plot.barY(cap, { x: "year", y: "mw", fill: cssVar("--brand"), rx: 3 }), Plot.ruleY([nat("government_goal_mw", 2030) ?? 0], { stroke: cssVar("--tech-solar"), strokeDasharray: "4 3" }), Plot.text(cap, { x: "year", y: "mw", text: (x: { mw: number }) => n0(x.mw), dy: -8, fontSize: 11 }), Plot.ruleY([0])] })} />
            <p className="mt-1 text-xs text-ink-muted">2030 and 2035: Bitkom trend forecast · amber line: government goal for 2030</p>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Electricity demand (TWh)</p>
            <PlotFigure deps={[s]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 40, ...axis(), x: { type: "band", label: null }, y: { label: null, grid: true }, marks: [Plot.barY(elec, { x: "year", y1: "lo", y2: "hi", fill: (x: { label: string }) => (x.label === "NEP A–C" ? cssVar("--accent") : cssVar("--brand")), insetLeft: 10, insetRight: 10 }), Plot.barY(elec, { x: "year", y: "lo", fill: (x: { label: string }) => (x.label === "NEP A–C" ? cssVar("--accent") : cssVar("--brand")), fillOpacity: 0.35, insetLeft: 10, insetRight: 10 }), Plot.text(elec, { x: "year", y: "hi", text: (x: { lo: number; hi: number }) => (x.lo === x.hi ? `${x.hi}` : `${x.lo}–${x.hi}`), dy: -8, fontSize: 11 }), Plot.ruleY([0])] })} />
            <p className="mt-1 text-xs text-ink-muted">Dark: Bitkom (range as solid top) · green: NEP scenarios A–C for 2037</p>
          </div>
        </div>
      </Section>

      <Section
        id="siting"
        eyebrow="Where new ones fit"
        title={`Best screen scores: ${top.slice(0, 3).map((d) => d.name).join(", ")}${scope === "outside" ? " (outside the big cities)" : ""}`}
        subtitle="A screening score per district: extra-high-voltage grid, internet exchange points, large rivers for cooling water, wind and solar nearby, people nearby to use the waste heat, and existing data centres. Change the weights to fit your project."
        asOf={asOf}
        source={src(["decix", "osm", "bitkom26"], "power grid © OpenStreetMap contributors via PyPSA-Eur; rivers Natural Earth; population © GeoBasis-DE / BKG; wind and solar parks: Marktstammdatenregister")}
        caveats={[si.method, "Water stress is not yet included: 109 registered sites lie in regions with water restrictions in summer 2026 (CORRECTIV)."]}
      >
        <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0">
            <DotMap geo={geo} dots={scoreDots} label="Map of German districts coloured by the data-centre screening score; darker and larger is better." />
            <p className="mt-2 text-xs text-ink-muted">Darker and larger dots: higher score with your weights</p>
          </div>
          <div className="min-w-0 space-y-5">
            <Segmented label="Districts" value={scope} onChange={setScope} options={[{ value: "all", label: "All districts" }, { value: "outside", label: "Outside big cities" }]} />
            <div>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Weights {custom && <span className="font-normal text-ink-muted">(your weights)</span>}</p>
                {custom && <button type="button" onClick={() => setW(si.weights)} className="text-xs text-accent underline underline-offset-2">Reset</button>}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                {FACTORS.map((k) => (
                  <label key={k} className="text-xs text-ink-muted">
                    <span className="flex justify-between"><span>{si.labels[k]}</span><span className="figures">{w[k]}</span></span>
                    <input type="range" min={0} max={50} step={5} value={w[k]} onChange={(ev) => setW({ ...w, [k]: Number(ev.target.value) })} className="mt-1 w-full accent-[var(--accent)]" aria-label={`Weight for ${si.labels[k]}`} />
                  </label>
                ))}
              </div>
            </div>
            <ol className="space-y-1.5 text-sm">
              {top.slice(0, 10).map((d, i) => (
                <li key={d.key} className="flex justify-between gap-3">
                  <span className="min-w-0"><span className="figures mr-2 text-ink-muted">{i + 1}</span>{d.name}<span className="block pl-5 text-[11px] text-ink-muted">{d.substation_km ?? "–"} km to EHV · {d.ixp_km} km to {d.ixp} · river {Math.min(d.river_km, d.mid_river_km)} km</span></span>
                  <span className="figures shrink-0 font-semibold">{d.total}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Section>

      <Section
        id="needs"
        eyebrow="What one needs and costs"
        title={`Per MW of IT: about ${need("grid_mw").mid} MW of grid, ${n0(need("energy_mwh").mid)} MWh a year and €${e.opex.electricity_eur_m_per_mw[0]}–${e.opex.electricity_eur_m_per_mw[1]} m of electricity; building costs $${e.capex.rows[0].low}–${e.capex.rows[0].high} m before equipment`}
        subtitle="Typical needs and costs per MW of IT capacity, and what announced German projects invest."
        asOf={asOf}
        source={src(["kpmg", "enefg", "nep", "bitkom26", "lbnl", "arcadis", "rackwitz"])}
        takeaways={[
          `Electricity is the largest running cost: ${e.opex.electricity_note}`,
          `Operating costs excluding electricity: $${e.opex.rows[0].low}–${e.opex.rows[0].high} m a year for a 30 MW facility (KPMG), mostly labour, then IT and network, then maintenance.`,
          `Announced investments range from €${Math.min(...e.capex.announced.map((x) => x.eur_m_per_mw))} m to €${Math.max(...e.capex.announced.map((x) => x.eur_m_per_mw))} m per MW: the high end includes the AI servers.`,
        ]}
        caveats={["KPMG ranges are European (Spain lowest, UK highest); Germany lies within them.", "Water use depends on the cooling design: dry cooling uses almost none, evaporative cooling a lot."]}
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {e.needs_per_mw.map((x) => (
            <div key={x.item} className="rounded-[20px] bg-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">{x.label}</p>
              <p className="figures mt-1 text-2xl font-extrabold">{x.mid.toLocaleString("en-GB")} <span className="text-sm font-semibold text-ink-muted">{x.unit}</span></p>
              <p className="figures text-xs text-ink-muted">range {x.low.toLocaleString("en-GB")}–{x.high.toLocaleString("en-GB")}</p>
              <p className="mt-2 text-[11px] leading-snug text-ink-muted">{x.note}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Announced investment per MW (€ m)</p>
            <PlotFigure deps={[e]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 170, ...axis(), x: { label: null, grid: true }, y: { label: null, domain: [...e.capex.announced].sort((a, b) => b.eur_m_per_mw - a.eur_m_per_mw).map((x) => x.operator) }, marks: [Plot.barX(e.capex.announced, { y: "operator", x: "eur_m_per_mw", fill: cssVar("--brand"), rx: 3 }), Plot.text(e.capex.announced, { y: "operator", x: "eur_m_per_mw", text: (x: { eur_m_per_mw: number; eur_bn: number; mw: number }) => `${x.eur_m_per_mw} (€${x.eur_bn} bn / ${x.mw} MW)`, dx: 6, textAnchor: "start", fontSize: 11 }), Plot.ruleX([0])] })} />
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Building and equipment, Europe (USD m per MW)</p>
            <ul className="space-y-3 text-sm">
              {e.capex.rows.map((r) => (
                <li key={r.component} className="rounded-[16px] border border-rule p-3">
                  <span className="figures text-lg font-extrabold">${r.low}–{r.high} m</span>
                  <span className="block">{r.component}</span>
                  {r.note && <span className="block text-xs text-ink-muted">{r.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section
        id="permits"
        eyebrow="Permits and people"
        title="A large data centre needs a land-use plan, building and emissions permits, often a water permit, a grid connection, and must meet the Energy Efficiency Act"
        subtitle="The main steps, the law behind them, who decides and how long it typically takes. Construction employs many; operation few."
        asOf={asOf}
        source={src(["law", "enefg", "jll", "correctiv", "ms_at", "rackwitz"])}
        takeaways={e.workforce.map((x) => x.text)}
        caveats={["Durations are typical ranges or statutory decision periods; the grid connection is usually the longest step."]}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-ink-muted"><tr><th className="py-1.5 pr-3 font-medium">Step</th><th className="py-1.5 pr-3 font-medium">Law</th><th className="py-1.5 pr-3 font-medium">Who decides</th><th className="py-1.5 pr-3 font-medium">Months</th><th className="py-1.5 font-medium">What to know</th></tr></thead>
            <tbody>
              {e.permits.map((p) => (
                <tr key={p.step} className="border-t border-rule align-top">
                  <td className="py-2 pr-3 font-semibold">{p.step}</td>
                  <td className="py-2 pr-3 text-ink-muted">{p.law}</td>
                  <td className="py-2 pr-3 text-ink-muted">{p.authority}</td>
                  <td className="figures py-2 pr-3">{p.months}</td>
                  <td className="py-2 text-ink-muted">{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
