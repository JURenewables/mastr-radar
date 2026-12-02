// Headline findings for the landing page, computed at build time from the
// explorer files (station 4 reads only public/data). Each links to its section.
import { readFile } from "node:fs/promises";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "public", "data");

export interface Finding {
  href: string;
  area: string;
  stat: string;
  statLabel: string;
  title: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function read(name: string): Promise<any | null> {
  try {
    return JSON.parse(await readFile(path.join(DATA_DIR, name), "utf8"));
  } catch {
    return null;
  }
}

const n0 = (v: number) => Math.round(v).toLocaleString("en-GB");
const gw = (mw: number) => (mw >= 1000 ? `${(mw / 1000).toFixed(1)} GW` : `${n0(mw)} MW`);
const pct = (v: number) => `${(v * 100).toFixed(1)} %`;

export async function loadFindings(): Promise<Finding[]> {
  const [supply, demand, dc, onshore, profit, players, hubs, redis, coloc] = await Promise.all([
    read("outlook/supply.json"),
    read("outlook/demand.json"),
    read("datacentres/sites.json"),
    read("auctions/onshore.json"),
    read("costs/profitability.json"),
    read("auctions/players.json"),
    read("hubs/hubs.json"),
    read("grid/redispatch.json"),
    read("auctions/colocation.json"),
  ]);
  const out: (Finding | null)[] = [];
  const safe = (f: () => Finding | null) => {
    try {
      out.push(f());
    } catch {
      out.push(null);
    }
  };
  safe(() => {
    const w = supply.on_track.find((x: any) => x.technology === "wind_onshore");
    const s = supply.on_track.find((x: any) => x.technology === "solar");
    return { href: "/outlook#buildout", area: "Energy outlook", stat: `${(w.needed_gw_per_year / w.trend_gw_per_year).toFixed(1)}×`, statLabel: "faster wind build-out needed", title: `Onshore wind must reach ${w.needed_gw_per_year} GW a year for 2030; solar is close (${s.trend_gw_per_year} of ${s.needed_gw_per_year} GW).` };
  });
  safe(() => {
    const h = demand.history_totals.at(-1);
    const c = demand.scenario_totals.filter((x: any) => x.year === 2037);
    return { href: "/outlook#demand", area: "Energy outlook", stat: `${n0(c.at(-1).gross_twh)} TWh`, statLabel: "demand in 2037 (NEP C)", title: `Electricity demand could double from ${n0(h.gross_twh)} TWh in ${h.year}: hydrogen, EVs, heat pumps and data centres.` };
  });
  safe(() => ({ href: "/datacentres#where", area: "Data centres", stat: gw(dc.totals.state_construction_mw), statLabel: "under construction", title: `On top of ${gw(dc.totals.state_mw_2026)} running; Brandenburg and the Rhenish mining area become new clusters next to Frankfurt.` }));
  safe(() => {
    const r = onshore.rounds.at(-1);
    const peak = Math.max(...onshore.rounds.map((x: any) => x.avg_ct ?? 0));
    return { href: "/wind#price", area: "Wind auctions", stat: `${r.avg_ct} ct`, statLabel: `average award, ${r.bid_date.slice(0, 7)}`, title: `Down ${Math.round((1 - r.avg_ct / peak) * 100)} % from the ${peak} ct peak: competition, not the ${r.ceiling_ct} ct cap, now sets prices.` };
  });
  safe(() => {
    const last = profit.wind.by_round.at(-1);
    return { href: "/profitability", area: "Profitability", stat: pct(last.project_irr_merchant.median), statLabel: "median project return, latest round (EEG, then merchant)", title: `Awarded wind projects earn a median ${pct(profit.wind.overall.project_irr_merchant.median)} since 2019 (EEG, then merchant); the newest round sits near its ${pct(last.hurdle_merchant.median)} hurdle.` };
  });
  safe(() => {
    const top = players.champions.rows.slice(0, 3).map((x: any) => x.group);
    return { href: "/players#champions", area: "Players", stat: top[0], statLabel: "leads the champions score", title: `Scale, speed to operation, momentum, breadth and MW per employee: ${top.join(", ")} lead.` };
  });
  safe(() => {
    const down = redis.last_12m.down_mwh.renewable;
    return { href: "/grid#redispatch", area: "Grid", stat: `${(down / 1e6).toFixed(1)} TWh`, statLabel: "renewables curtailed, last 12 months", title: `Grid bottlenecks: most curtailment sits at a few North Sea substations such as ${redis.last_12m.renewable_substations[0].asset.replace("UW ", "")}.` };
  });
  safe(() => {
    const pure = coloc.combos.find((x: any) => x.tier === "same_location" && x.combo === "wind+battery");
    const near = coloc.combos.find((x: any) => x.tier === "nearby" && x.combo === "wind+battery");
    return { href: "/wind#colocation", area: "Co-location", stat: `${near.sites}`, statLabel: "batteries next to wind farms", title: `Only ${pure?.sites ?? 0} wind + battery sites share one grid connection without solar; most are still planned.` };
  });
  safe(() => ({ href: "/hubs#hubs", area: "Hubs", stat: `${hubs.totals.hubs}`, statLabel: "multi-asset hubs", title: `Places where wind, solar, batteries, gas, hydrogen and large consumers meet within 2 km, with a siting score for the next ones.` }));
  return out.filter((x): x is Finding => x !== null);
}
