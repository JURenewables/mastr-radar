"use client";

// Energy outlook (contract v1.16): outlook/supply.json and outlook/demand.json.
import * as Plot from "@observablehq/plot";
import { useEffect, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { Loading, Section, Segmented, Stat } from "@/components/monitor/ui";
import { cssVar } from "@/lib/theme";

type Tech = "solar" | "wind_onshore" | "wind_offshore";
interface Src { id: string; name: string; url: string }
interface Target { technology: string; year: number; gw: number; source: string }
interface Scen { source: string; scenario: string; year: number; technology: string; gw: number; twh: number | null; note: string | null }
interface Trend { technology: string; year: number; gw: number; kind: "actual" | "trend" }
interface OnTrack { technology: string; target_gw: number; installed_gw: number; as_of_year: number; needed_gw_per_year: number; trend_gw_per_year: number; on_track: boolean; trend_2030_gw: number }
interface Supply { as_of: string; sources: Src[]; targets: Target[]; scenarios: Scen[]; shares: { source: string; scenario: string; year: number; metric: string; pct: number; qualifier: string }[]; trend: Trend[]; trend_rule: string; on_track: OnTrack[] }
interface DRow { scenario: string; year: number; sector: string; subsector: string | null; twh: number }
interface Demand {
  as_of: string;
  sources: Src[];
  history: { year: number; sector: string; twh: number }[];
  history_totals: { year: number; net_twh: number; gross_twh: number }[];
  totals: { source: string; scenario: string; year: number; twh: number }[];
  scenarios: DRow[];
  scenario_totals: { scenario: string; year: number; net_twh: number; gross_twh: number }[];
  drivers: { column: string; indicator: string; value: number }[];
  by_use_2024: { sector: string; use: string; twh: number }[];
  adoption: { indicator: string; unit: string; key: string; value: number; source: string; note: string | null }[];
  goals: { indicator: string; year: number; value: number; text: string; source: string }[];
  industry_notes: { text: string; source: string }[];
}

const TECH_LABEL: Record<string, string> = { solar: "Solar", wind_onshore: "Onshore wind", wind_offshore: "Offshore wind", biomass: "Biomass", storage: "Storage" };
const TECH_VAR: Record<string, string> = { solar: "--tech-solar", wind_onshore: "--tech-wind-onshore", wind_offshore: "--tech-wind-offshore", biomass: "--tech-biomass" };
const SECTOR_LABEL: Record<string, string> = { industry: "Industry", households: "Households", commerce: "Commerce and services", transport: "Transport", electrolysis: "Hydrogen (electrolysis)", district_heat: "District heating", energy_sector: "Energy sector" };
const SECTORS = ["industry", "households", "commerce", "transport", "electrolysis", "district_heat", "energy_sector"];
const SECTOR_COLORS = ["#0b3d3a", "#0e9f6e", "#7cc4a4", "#3b82f6", "#a3e635", "#f59e0b", "#94a3b8"];
const SUB_LABEL: Record<string, string> = { heat_pumps: "Heat pumps", data_centres: "Data centres", cars_bev: "Electric cars", heavy_trucks: "Electric trucks", light_trucks: "Electric vans", large_heat_pumps: "Large heat pumps (district heat)", electric_boilers: "Electric boilers", appliances: "Appliances", direct_electric_heat: "Direct electric heating", rail_bus: "Rail and buses", cars_phev: "Plug-in hybrids" };
const USE_LABEL: Record<string, string> = { mechanical: "Motors and drives", process_heat: "Process heat (cooking in homes)", cooling: "Cooling", ict: "IT and communication", lighting: "Lighting", space_heat_hot_water: "Space heat and hot water" };

const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "12px", color: cssVar("--ink-muted") } });
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const n0 = (v: number) => Math.round(v).toLocaleString("en-GB");

export function EnergyOutlook({ version }: { version: string }) {
  const [s, setS] = useState<Supply | null>(null);
  const [d, setD] = useState<Demand | null>(null);
  const [tech, setTech] = useState<Tech>("solar");
  const [scen, setScen] = useState("NEP B 2045");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([fetch(`/data/outlook/supply.json?v=${version}`).then((r) => r.json()), fetch(`/data/outlook/demand.json?v=${version}`).then((r) => r.json())])
      .then(([a, b]) => { setS(a); setD(b); })
      .catch(() => setFailed(true));
  }, [version]);
  if (failed) return <p className="pb-10 text-ink-muted">The outlook files are not available yet.</p>;
  if (!s || !d) return <Loading height={480} />;

  const asOf = day(s.as_of);
  const src = (ids: string[]) => (
    <>
      Sources:{" "}
      {ids.map((id, i) => {
        const x = s.sources.find((y) => y.id === id) ?? d.sources.find((y) => y.id === id);
        return x ? (
          <span key={id}>
            {i > 0 && "; "}
            <a href={x.url} className="underline decoration-rule underline-offset-2" target="_blank" rel="noreferrer">{x.name}</a>
          </span>
        ) : null;
      })}
      ; register trend: Marktstammdatenregister, as of {asOf}. Data processed by Wattlas.
    </>
  );

  // --- Supply
  const ot = (t: string) => s.on_track.find((x) => x.technology === t);
  const solar = ot("solar")!;
  const won = ot("wind_onshore")!;
  const pace = won.needed_gw_per_year / Math.max(0.1, won.trend_gw_per_year);
  const color = cssVar(TECH_VAR[tech]);
  const actual = s.trend.filter((t) => t.technology === tech && t.kind === "actual" && t.year >= 2010);
  const lastActual = actual.at(-1)!;
  const trendLine = [lastActual, ...s.trend.filter((t) => t.technology === tech && t.kind === "trend")];
  const targets = s.targets.filter((t) => t.technology === tech);
  const scen1 = s.scenarios.filter((x) => x.technology === tech);
  const winds = tech !== "solar" ? s.scenarios.filter((x) => x.technology === "wind") : [];

  // --- Demand
  const h24 = d.history_totals.at(-1)!;
  const nepB45 = d.scenario_totals.find((x) => x.scenario === "NEP B" && x.year === 2045)!;
  const t2030 = d.totals.filter((x) => x.year === 2030);
  const nep37 = d.scenario_totals.filter((x) => x.year === 2037);
  const hist24 = d.history.filter((x) => x.year === 2024);
  const stack = [
    ...hist24.map((x) => ({ col: "2024 (actual)", sector: x.sector, twh: x.twh })),
    ...d.scenarios.filter((x) => !x.subsector).map((x) => ({ col: `${x.scenario} ${x.year}`, sector: x.sector, twh: x.twh })),
  ];
  const cols = ["2024 (actual)", ...d.scenario_totals.map((x) => `${x.scenario} ${x.year}`)];
  const subs = d.scenarios.filter((x) => x.subsector && `${x.scenario} ${x.year}` === scen && !["appliances", "rail_bus", "cars_phev", "direct_electric_heat"].includes(x.subsector)).sort((a, b) => b.twh - a.twh);
  const dc = d.scenarios.filter((x) => x.subsector === "data_centres");
  const totalsPlot = [
    ...d.history_totals.map((x) => ({ year: x.year, twh: x.gross_twh, label: "Actual (gross)", kind: "actual" })),
    ...d.totals.map((x) => ({ year: x.year, twh: x.twh, label: x.scenario, kind: x.scenario.startsWith("NEP") ? "nep" : "other" })),
  ];

  // --- Adoption
  const ad = (i: string) => d.adoption.filter((x) => x.indicator === i);
  const bev = ad("bev_stock").map((x) => ({ year: Number(x.key), v: x.value / 1e6 }));
  const hpSales = ad("heat_pump_sales").map((x) => ({ year: Number(x.key), v: x.value / 1000 }));
  const heating = ad("heating_share_2025").map((x) => ({ k: x.key, v: x.value }));
  const goal = (i: string) => d.goals.find((g) => g.indicator === i);
  const evDriver = (c: string) => d.drivers.find((x) => x.indicator === "ev_million" && x.column === c)?.value;
  const hpDriver = (c: string) => d.drivers.find((x) => x.indicator === "heat_pumps_million" && x.column === c)?.value;
  const bevNow = bev.at(-1)!;
  const byUse = d.by_use_2024;

  return (
    <>
      <Section
        id="buildout"
        eyebrow="Build-out against targets"
        title={`Solar is close to its path (${solar.trend_gw_per_year} of ${solar.needed_gw_per_year} GW a year needed); onshore wind must build ${pace.toFixed(1)}× faster than in the last three years`}
        subtitle="Our register trend against the targets in law (EEG 2023, offshore wind act) and the scenarios of the grid development plan (NEP 2025, approved by the Bundesnetzagentur) and other studies. Pick a technology."
        asOf={asOf}
        source={src(["eeg", "windseeg", "nep", "agora_knde", "cat", "ca", "iea"])}
        takeaways={[
          `Solar: ${solar.installed_gw} GW at the end of ${solar.as_of_year}; the straight-line trend reaches ${solar.trend_2030_gw} GW in 2030 against a target of ${solar.target_gw} GW.`,
          `Onshore wind: ${won.installed_gw} GW; ${won.needed_gw_per_year} GW a year are needed to reach ${won.target_gw} GW, against ${won.trend_gw_per_year} GW a year net in the last three years. Record auction volumes since 2024 should lift build-out from 2026 on (see Wind & auctions).`,
          (() => {
            const off = ot("wind_offshore");
            return off ? `Offshore wind: ${off.installed_gw} GW today, ${off.target_gw} GW by 2030 in law; the trend points to about ${off.trend_2030_gw} GW. Offshore comes in large steps, so a trend line understates it.` : "";
          })(),
          `IEA (Renewables 2025): wind and solar reach about ${s.shares.find((x) => x.metric.startsWith("wind and solar"))?.pct} % of German generation by 2030, solar about ${s.shares.find((x) => x.metric.startsWith("solar"))?.pct} %. The law aims for at least 80 % renewables in gross demand.`,
        ]}
        caveats={[s.trend_rule.charAt(0).toUpperCase() + s.trend_rule.slice(1) + "; a yardstick, not a forecast.", "NEP onshore A 2037: the approval gives 126.6 or 140.5 GW; the lower value is shown.", "Studies differ in date and assumptions; they are benchmarks, not predictions by Wattlas."]}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {s.on_track.filter((x) => ["solar", "wind_onshore", "wind_offshore"].includes(x.technology)).map((x) => (
            <Stat
              key={x.technology}
              label={`${TECH_LABEL[x.technology]}: ${x.on_track ? "on track" : "behind"}`}
              value={`${x.installed_gw} GW`}
              sub={`target ${x.target_gw} GW in 2030 · need ${x.needed_gw_per_year} GW/yr, trend ${x.trend_gw_per_year}`}
              swatch={cssVar(TECH_VAR[x.technology])}
            />
          ))}
        </div>
        <div className="mt-6">
          <Segmented label="Technology" value={tech} onChange={setTech} options={(["solar", "wind_onshore", "wind_offshore"] as Tech[]).map((t) => ({ value: t, label: TECH_LABEL[t], swatch: cssVar(TECH_VAR[t]) }))} />
        </div>
        <div className="mt-4">
          <PlotFigure
            deps={[tech, s]}
            render={(width) =>
              Plot.plot({
                width,
                height: 380,
                marginLeft: 44,
                marginRight: 120,
                ...axis(),
                x: { label: null, domain: [2010, 2046], tickFormat: (v: number) => String(v) },
                y: { label: "GW", grid: true },
                marks: [
                  Plot.areaY(actual, { x: "year", y: "gw", fill: color, fillOpacity: 0.12 }),
                  Plot.lineY(actual, { x: "year", y: "gw", stroke: color, strokeWidth: 2.5 }),
                  Plot.lineY(trendLine, { x: "year", y: "gw", stroke: color, strokeDasharray: "4 4", strokeWidth: 1.5 }),
                  Plot.text(trendLine.slice(-1), { x: "year", y: "gw", text: () => "our trend", dx: 6, textAnchor: "start", fill: color, fontSize: 11 }),
                  Plot.lineY(targets, { x: "year", y: "gw", stroke: cssVar("--ink"), strokeWidth: 1, curve: "step-after" }),
                  Plot.dot(targets, { x: "year", y: "gw", r: 4, fill: cssVar("--ink"), tip: true, title: (t: Target) => `Target in law ${t.year}: ${t.gw} GW` }),
                  Plot.text(targets.slice(-1), { x: "year", y: "gw", text: () => "target in law", dx: 8, textAnchor: "start", fontSize: 11 }),
                  Plot.dot(scen1, { x: "year", y: "gw", r: 5, stroke: cssVar("--accent"), strokeWidth: 2, fill: cssVar("--paper"), tip: true, title: (x: Scen) => `${x.scenario} ${x.year}: ${x.gw} GW${x.twh ? `, ${x.twh} TWh` : ""}` }),
                  Plot.text(scen1, { x: "year", y: "gw", text: "scenario", dx: 9, textAnchor: "start", fontSize: 10, fill: cssVar("--ink-muted") }),
                  Plot.ruleY([0]),
                ],
              })
            }
          />
          <p className="mt-2 text-xs text-ink-muted">Line: register (actual) · dashed: straight-line trend · black steps: targets in law · open circles: scenarios and benchmarks{winds.length ? ` · combined wind benchmarks: ${winds.map((w) => `${w.scenario} ${w.year} ${w.gw} GW`).join("; ")}` : ""}</p>
        </div>
      </Section>

      <Section
        id="demand"
        eyebrow="Electricity demand"
        title={`Demand could more than double: from ${n0(h24.gross_twh)} TWh in ${h24.year} to ${n0(nep37[0].gross_twh)}–${n0(nep37.at(-1)!.gross_twh)} TWh in 2037 in the grid plan; studies for 2030 range from ${Math.min(...t2030.map((x) => x.twh))} to ${Math.max(...t2030.map((x) => x.twh))} TWh`}
        subtitle="Gross electricity demand: actual values and benchmarks, then net demand by sector today and in the grid plan scenarios (A: more hydrogen, C: most electrification)."
        asOf={asOf}
        source={src(["ageb", "nep", "eeg_reason", "monitoring", "agora_kns"])}
        takeaways={[
          `Today ${n0(h24.net_twh)} TWh net: industry ${n0(hist24.find((x) => x.sector === "industry")!.twh)}, households ${n0(hist24.find((x) => x.sector === "households")!.twh)}, commerce ${n0(hist24.find((x) => x.sector === "commerce")!.twh)}, transport only ${n0(hist24.find((x) => x.sector === "transport")!.twh)} TWh.`,
          `In NEP B 2045 net demand reaches ${n0(nepB45.net_twh)} TWh. New loads drive it: hydrogen production, electric cars and trucks, heat pumps and data centres.`,
          `The government's 2030 monitoring (2025) expects only 600–700 TWh in 2030, below the 750 TWh the EEG targets were built on; the 80 % renewables share is then easier to reach.`,
        ]}
        caveats={["History is net consumption by sector (AG Energiebilanzen); grid losses and own use are not in the sectors.", "NEP sector values are inputs of the grid plan, chosen to test the grid, not predictions."]}
      >
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Gross demand: actual and benchmarks (TWh)</p>
            <PlotFigure
              deps={[d]}
              render={(width) =>
                Plot.plot({
                  width,
                  height: 320,
                  marginLeft: 44,
                  ...axis(),
                  x: { label: null, domain: [2019, 2046], tickFormat: (v: number) => String(v) },
                  y: { label: "TWh", grid: true, domain: [0, 1350] },
                  marks: [
                    Plot.lineY(totalsPlot.filter((x) => x.kind === "actual"), { x: "year", y: "twh", stroke: cssVar("--ink"), strokeWidth: 2 }),
                    Plot.dot(totalsPlot.filter((x) => x.kind !== "actual"), { x: "year", y: "twh", r: 5, fill: (x: { kind: string }) => (x.kind === "nep" ? cssVar("--accent") : cssVar("--tech-solar")), tip: true, title: (x: { label: string; year: number; twh: number }) => `${x.label} ${x.year}: ${n0(x.twh)} TWh` }),
                    Plot.text(totalsPlot.filter((x) => x.kind === "nep"), { x: "year", y: "twh", text: (x: { label: string }) => x.label.replace("NEP ", ""), dx: 9, textAnchor: "start", fontSize: 10 }),
                    Plot.ruleY([0]),
                  ],
                })
              }
            />
            <p className="mt-2 text-xs text-ink-muted">Line: actual · green: NEP A/B/C · amber: government, monitoring and Agora values for 2030</p>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Net demand by sector (TWh)</p>
            <PlotFigure
              deps={[d]}
              render={(width) =>
                Plot.plot({
                  width,
                  height: 320,
                  marginLeft: 44,
                  marginBottom: 54,
                  ...axis(),
                  x: { label: null, domain: cols, tickRotate: -30 },
                  y: { label: "TWh", grid: true },
                  color: { domain: SECTORS, range: SECTOR_COLORS, tickFormat: (k: string) => SECTOR_LABEL[k], legend: false },
                  marks: [Plot.barY(stack, { x: "col", y: "twh", fill: "sector", order: SECTORS, tip: true, title: (x: { sector: string; twh: number; col: string }) => `${x.col}: ${SECTOR_LABEL[x.sector]} ${n0(x.twh)} TWh` }), Plot.ruleY([0])],
                })
              }
            />
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
              {SECTORS.slice(0, 6).map((k, i) => (
                <span key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SECTOR_COLORS[i] }} aria-hidden />{SECTOR_LABEL[k]}</span>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section
        id="drivers"
        eyebrow="New loads"
        title={`Data centres alone add ${dc.find((x) => x.scenario === "NEP A")?.twh}–${dc.find((x) => x.scenario === "NEP C")?.twh} TWh by 2037 in the grid plan, three to five times the 23 TWh they use today`}
        subtitle="Where the extra demand comes from, by use, in the chosen scenario."
        asOf={asOf}
        source={src(["nep"])}
        takeaways={[
          `Heat pumps: ${hpDriver("2024")} million today (households and commerce), ${hpDriver("NEP B 2037")} million in NEP B 2037 and ${hpDriver("NEP B 2045")} million in 2045.`,
          `Electric vehicles: ${evDriver("2024")} million in 2024 in the NEP reference; ${evDriver("NEP B 2037")} million in NEP B 2037.`,
          "Today's data-centre use of about 23 TWh (2026) is a Bitkom/Borderstep estimate; see the Data centres page.",
          "Data centres: the NEP counts all projects up to 'advanced planning' fully and planned ones at 25 % (B) or 50 % (C), at 5,000 full-load hours.",
        ]}
      >
        <Segmented label="Scenario" value={scen} onChange={setScen} options={d.scenario_totals.map((x) => ({ value: `${x.scenario} ${x.year}`, label: `${x.scenario.replace("NEP ", "")} ${x.year}` }))} />
        <div className="mt-4">
          <PlotFigure
            deps={[scen, d]}
            render={(width) =>
              Plot.plot({
                width,
                height: Math.max(220, subs.length * 32),
                marginLeft: 210,
                ...axis(),
                x: { label: "TWh", grid: true },
                y: { label: null, domain: subs.map((x) => SUB_LABEL[x.subsector!] ?? x.subsector!) },
                marks: [
                  Plot.barX(subs, { y: (x: DRow) => SUB_LABEL[x.subsector!] ?? x.subsector, x: "twh", fill: cssVar("--accent"), rx: 3 }),
                  Plot.text(subs, { y: (x: DRow) => SUB_LABEL[x.subsector!] ?? x.subsector, x: "twh", text: (x: DRow) => `${n0(x.twh)}`, dx: 6, textAnchor: "start", fontSize: 11 }),
                  Plot.ruleX([0]),
                ],
              })
            }
          />
        </div>
        <p className="mt-3 text-sm">More on where data centres go and what they need: <a href="/datacentres" className="font-semibold text-accent underline underline-offset-2">Data centres →</a></p>
      </Section>

      <Section
        id="electrification"
        eyebrow="Electrification today"
        title={`${(bevNow.v).toFixed(1)} million electric cars on the road; the goal is ${n0((goal("bev_stock")?.value ?? 0) / 1e6)} million by 2030`}
        subtitle="Stock of battery-electric cars, heat pump sales and how Germany's homes are heated."
        asOf={asOf}
        source={src(["kba", "bwp", "bdew_heat"])}
        takeaways={[
          `Electric cars grew by ${n0((bevNow.v - bev.at(-2)!.v) * 1000)} thousand in the last year; reaching 15 million by 2030 would need about ${((15 - bevNow.v) / (2030 - bevNow.year)).toFixed(1)} million a year.`,
          `Heat pump sales recovered to ${n0(hpSales.at(-1)!.v)} thousand in ${hpSales.at(-1)!.year}, still below the government's goal of 500,000 a year.`,
          `District heating already serves ${heating.find((x) => x.k === "district_heat")?.v} % of homes; heat pumps (with solar and geothermal) ${heating.find((x) => x.k === "heat_pump_solar")?.v} %. Gas still heats ${heating.find((x) => x.k === "gas")?.v} %.`,
        ]}
      >
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Electric cars (million, 1 Jan)</p>
            <PlotFigure deps={[d]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 36, ...axis(), x: { label: null, tickFormat: (v: number) => String(v) }, y: { label: null, grid: true }, marks: [Plot.barY(bev, { x: "year", y: "v", fill: cssVar("--tech-wind-onshore"), rx: 2 }), Plot.text(bev.slice(-1), { x: "year", y: "v", text: (x: { v: number }) => x.v.toFixed(2), dy: -8, fontSize: 11 }), Plot.ruleY([0])] })} />
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Heat pump sales (thousand a year)</p>
            <PlotFigure deps={[d]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 36, ...axis(), x: { type: "band", label: null }, y: { label: null, grid: true, domain: [0, 550] }, marks: [Plot.barY(hpSales, { x: "year", y: "v", fill: cssVar("--accent"), rx: 2 }), Plot.ruleY([500], { stroke: cssVar("--ink"), strokeDasharray: "3 3" }), Plot.text([{ y: 500 }], { y: "y", frameAnchor: "left", text: () => "goal 500k", dy: -8, dx: 4, fontSize: 11 }), Plot.ruleY([0])] })} />
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">How homes are heated, 2025 (%)</p>
            <PlotFigure deps={[d]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 110, ...axis(), x: { label: null, grid: true }, y: { label: null, domain: heating.map((x) => x.k) , tickFormat: (k: string) => ({ gas: "Gas", oil: "Oil", district_heat: "District heat", heat_pump_solar: "Heat pump, solar", wood: "Wood", electric: "Electric" } as Record<string, string>)[k] ?? k }, marks: [Plot.barX(heating, { y: "k", x: "v", fill: (x: { k: string }) => (x.k === "district_heat" || x.k === "heat_pump_solar" ? cssVar("--accent") : cssVar("--ink-muted")), rx: 2 }), Plot.ruleX([0])] })} />
          </div>
        </div>
      </Section>

      <Section
        id="industry"
        eyebrow="Industry"
        title="Industry uses most of its electricity for motors and drives; electrifying process heat is the big lever ahead"
        subtitle="Electricity by use in 2024 for industry, commerce and households (TWh)."
        asOf={asOf}
        source={src(["ageb_use", "nep_industry", "nep"])}
        takeaways={d.industry_notes.map((x) => x.text)}
      >
        <PlotFigure
          deps={[d]}
          render={(width) =>
            Plot.plot({
              width,
              height: 260,
              marginLeft: 150,
              ...axis(),
              x: { label: "TWh", grid: true },
              y: { label: null, domain: ["industry", "commerce", "households"], tickFormat: (k: string) => SECTOR_LABEL[k] },
              color: { domain: Object.keys(USE_LABEL), range: ["#0b3d3a", "#f59e0b", "#3b82f6", "#8b5cf6", "#a3e635", "#ef4444"] },
              marks: [Plot.barX(byUse, { y: "sector", x: "twh", fill: "use", tip: true, title: (x: { use: string; twh: number }) => `${USE_LABEL[x.use]}: ${x.twh} TWh` }), Plot.ruleX([0])],
            })
          }
        />
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
          {Object.entries(USE_LABEL).map(([k, v], i) => (
            <span key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: ["#0b3d3a", "#f59e0b", "#3b82f6", "#8b5cf6", "#a3e635", "#ef4444"][i] }} aria-hidden />{v}</span>
          ))}
        </div>
      </Section>
    </>
  );
}
