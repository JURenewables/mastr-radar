"use client";

import type { ReactNode } from "react";
import { useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import * as C from "@/components/fr/charts";
import { Loading, Segmented, Stat } from "@/components/monitor/ui";
import { FOCUS_TECHS, FOCUS_TENDERS, FR_GEO_SOURCE, FR_LABEL, FR_MARKET_SOURCE, FR_SOURCE, FR_TENDER_SOURCE, type FrData, type FrFocus, type FrSite, type FrTech, TENDER_COLOR, TENDER_LABEL, frColor, frDate, gw, useFrance } from "@/lib/fr";

export function FrSection({ id, eyebrow, title, lead, source, note, children }: { id: string; eyebrow: string; title: string; lead?: ReactNode; source: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} className="my-6 scroll-mt-28 rounded-[28px] bg-surface px-4 py-8 sm:my-8 sm:px-10 sm:py-10">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{eyebrow}</p>
      <h2 className="mt-3 max-w-3xl text-2xl leading-[1.1] sm:text-[2.2rem]">{title}</h2>
      {lead && <p className="mt-2 max-w-2xl text-ink-muted">{lead}</p>}
      <div className="mt-6">{children}</div>
      <p className="mt-5 text-xs text-ink-muted">{note && <>{note} </>}{source}</p>
    </section>
  );
}

export const lateNote = (asOf: string) => `Register snapshot of ${asOf}, published twice a year; sites can be added weeks after commissioning, so the last months are incomplete.`;

export function FranceDashboard({ version, focus }: { version: string; focus: FrFocus }) {
  const d = useFrance(version);
  if (d === null) return <Loading height={600} />;
  if (d === false)
    return (
      <div className="rounded-[24px] border border-rule bg-surface p-6">
        <p className="font-bold">The French figures arrive with the next data run.</p>
        <p className="mt-1 text-sm text-ink-muted">The pipeline builds them every night from the national register; this page fills itself once they are there.</p>
      </div>
    );
  return <Body d={d} focus={focus} />;
}

function Body({ d, focus }: { d: FrData; focus: FrFocus }) {
  const o = d.overview;
  const asOf = frDate(o.as_of);
  const techs = FOCUS_TECHS[focus];
  const src = FR_SOURCE(asOf);
  const late = lateNote(asOf);
  const total = (t: FrTech) => o.totals.find((x) => x.technology === t);
  const b = C.buildout(d, techs);
  const tg = C.targets(d, techs);
  const mo = C.months(d, techs);
  const rg = C.regions(d, techs);
  const sz = C.sizes(d, techs);
  const vt = C.voltage(d, techs);
  const yl = C.yields(d, techs);
  const mk = C.market(d, focus);
  const solar = total("solar");

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {techs.map((t) => {
          const x = total(t);
          const y = C.ytd(d, t);
          return (
            <Stat
              key={t}
              label={FR_LABEL[t]}
              swatch={frColor(t)}
              value={gw(x?.mw ?? 0)}
              sub={`${(x?.sites ?? 0).toLocaleString("en-GB")} sites · ${y.now > 0 ? `+${gw(y.now)}` : "–"} Jan–${y.monthName} ${y.year}${y.before > 0 ? ` (${y.now >= y.before ? "+" : "−"}${Math.abs(Math.round((y.now / y.before - 1) * 100))}% y/y)` : ""}`}
            />
          );
        })}
      </div>
      {focus !== "wind" && solar && (
        <p className="mt-3 text-sm text-ink-muted">Solar includes {gw(solar.small_mw)} from {solar.small_sites.toLocaleString("en-GB")} sites under 36 kW that the register only gives as totals per area (no usable date, so they are not in the yearly charts).</p>
      )}

      <FrSection id="buildout" eyebrow="Build-out" title={b.title} lead="Capacity commissioned per year, by technology." source={src} note={late}>
        <PlotFigure deps={[b.rows]} render={b.render} />
      </FrSection>

      {tg && (
        <FrSection id="targets" eyebrow="Targets" title={tg.title} lead="Installed capacity per year against the 2028 range of the energy plan in force (PPE2). PPE3 is not shown until it is in force." source={tg.source}>
          <PlotFigure deps={[techs]} render={tg.render} />
        </FrSection>
      )}

      <FrSection id="months" eyebrow="Month by month" title={`What went online in the last ${mo.years} years, month by month`} lead="Capacity commissioned per month. Wind comes in steps (one park can be 50 MW); solar is steadier." source={src} note={late}>
        <PlotFigure deps={[mo.rows]} render={mo.render} />
      </FrSection>

      <MapSection d={d} techs={techs} src={src} />

      <FrSection id="regions" eyebrow="Regions" title={rg.title} lead="Installed capacity by region, including overseas regions." source={src}>
        <PlotFigure deps={[techs]} render={rg.render} />
      </FrSection>

      <FrSection id="sizes" eyebrow="Size" title={sz.title} lead="Share of capacity by site size (single sites; totals of sites under 36 kW not included). A French site is a whole park, not a single turbine." source={src}>
        <PlotFigure deps={[techs]} render={sz.render} />
      </FrSection>

      <FrSection id="grid" eyebrow="Grid level" title={`${Math.round(vt.mvShare(techs[0]) * 100)}% of ${FR_LABEL[techs[0]].toLowerCase()} capacity connects at medium voltage`} lead="Share of capacity by connection voltage (single sites)." source={src}>
        <PlotFigure deps={[techs]} render={vt.render} />
      </FrSection>

      {yl && (
        <FrSection id="yield" eyebrow="Yield" title={yl.title} lead="Capacity factor from the energy each site fed into the grid over the last 12 months (sites older than 18 months; weighted by capacity). Germany's register has no such field." source={src} note="Fed-in energy excludes own use, so self-consuming rooftops look lower.">
          <PlotFigure deps={[techs]} render={yl.render} />
        </FrSection>
      )}

      <TenderSection d={d} focus={focus} />

      {mk && (
        <FrSection id="market" eyebrow="Market" title={mk.title} lead={`Monthly day-ahead baseload price and the volume-weighted price that ${focus === "all" ? "solar and wind" : focus} captured, France bidding zone. ${mk.negative.toLocaleString("en-GB")} hours with negative prices in the last 12 months.`} source={FR_MARKET_SOURCE} note="Monthly averages of hourly prices.">
          <PlotFigure deps={[focus]} render={mk.render} />
        </FrSection>
      )}

      <SitesSection sites={d.sites.sites.filter((s) => techs.includes(s.technology))} asOf={d.sites.as_of} minMw={d.sites.min_mw} src={src} />
    </div>
  );
}

export function TenderTable({ rows }: { rows: C.TenderRow[] }) {
  return (
    <div className="overflow-x-auto rounded-[16px] border border-rule bg-paper">
      <table className="figures w-full text-[13px]">
        <thead className="bg-surface text-left text-ink-muted">
          <tr><th className="px-3 py-2">Tender</th><th className="px-3 py-2">Round</th><th className="px-3 py-2">Result</th><th className="px-3 py-2 text-right">Volume MW</th><th className="px-3 py-2 text-right">Bids MW</th><th className="px-3 py-2 text-right">Awarded MW</th><th className="px-3 py-2 text-right">Awards</th><th className="px-3 py-2 text-right">€/MWh</th><th className="px-3 py-2">Report</th></tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={`${r.family}${r.period}`} className="border-t border-rule">
              <td className="whitespace-nowrap px-3 py-1.5"><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: TENDER_COLOR(r.family) }} />{TENDER_LABEL[r.family]}</td>
              <td className="px-3 py-1.5">{r.period}</td>
              <td className="whitespace-nowrap px-3 py-1.5">{frDate(r.result_date)}</td>
              <td className="px-3 py-1.5 text-right">{r.volume_mw.toLocaleString("en-GB")}</td>
              <td className="px-3 py-1.5 text-right">{r.bids_mw == null ? "–" : Math.round(r.bids_mw).toLocaleString("en-GB")}</td>
              <td className="px-3 py-1.5 text-right">{Math.round(r.awarded_mw).toLocaleString("en-GB")}</td>
              <td className="px-3 py-1.5 text-right">{r.awards}</td>
              <td className="px-3 py-1.5 text-right font-semibold" title={r.note ?? undefined}>{r.award_price.toLocaleString("en-GB", { minimumFractionDigits: 2 })}{r.note ? "*" : ""}</td>
              <td className="px-3 py-1.5"><a href={r.source} target="_blank" rel="noreferrer" className="text-accent hover:underline">CRE ↗</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TenderSection({ d, focus }: { d: FrData; focus: FrFocus }) {
  const [table, setTable] = useState(false);
  const t = C.tenders(d, FOCUS_TENDERS[focus]);
  if (!t) return null;
  return (
    <FrSection id="tenders" eyebrow="CRE tenders" title={t.title} lead={`Capacity-weighted award price per round of the PPE2 tenders: 20-year contracts for difference on the reference price. ${t.fams.map((f) => `${TENDER_LABEL[f]} ${t.awardedGw(f).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW`).join(", ")} awarded since 2021.`} source={FR_TENDER_SOURCE} note="* see the note in the CRE report (e.g. bonuses included, or a price worked back from the stated change where CRE redacted it).">
      <PlotFigure deps={[focus]} render={t.priceRender} />
      <h3 className="mt-8 text-lg font-extrabold">{t.coverTitle}</h3>
      <p className="mt-1 text-sm text-ink-muted">Capacity bid ÷ capacity called per round. Below 1× a round cannot fill; {t.under.length} of {t.rows.length} rounds shown awarded less than 95% of the volume.</p>
      <div className="mt-3"><PlotFigure deps={[focus]} render={t.coverRender} /></div>
      <button type="button" onClick={() => setTable(!table)} className="mt-4 rounded-full border border-rule px-4 py-1.5 text-sm font-semibold">{table ? "Hide" : "Show"} all {t.rows.length} rounds</button>
      {table && <div className="mt-3"><TenderTable rows={t.rows} /></div>}
      <a href="/fr/tenders" className="ml-2 mt-4 inline-flex rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper">Full tender analysis: winners, land, commitments, CfD →</a>
    </FrSection>
  );
}

function MapSection({ d, techs, src }: { d: FrData; techs: FrTech[]; src: string }) {
  const options = techs.filter((t) => t !== "wind_offshore");
  const [t, setT] = useState<FrTech>(options[0]);
  const m = C.depMap(d, t);
  return (
    <FrSection id="map" eyebrow="Where" title={m.title} lead="Capacity per 1,000 km² by department (mainland France and Corsica). The register gives no coordinates, so the map works at department level." source={`${src} ${FR_GEO_SOURCE}`}>
      {options.length > 1 && <Segmented label="Technology" value={t} onChange={setT} options={options.map((x) => ({ value: x, label: FR_LABEL[x], swatch: frColor(x) }))} />}
      <div className="mt-4 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <PlotFigure height={0} deps={[t]} render={m.render} />
        <div>
          <p className="text-sm font-bold">Largest departments</p>
          <ol className="figures mt-2 space-y-1.5 text-sm">
            {m.top.map((x, i) => (
              <li key={x.code} className="flex items-baseline gap-2 border-b border-rule pb-1.5">
                <span className="w-5 text-ink-muted">{i + 1}</span>
                <span className="flex-1">{x.name} <span className="text-ink-muted">({x.code}) · {x.region}</span></span>
                <span className="font-bold">{gw(x.mw[t] ?? 0)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </FrSection>
  );
}

export function sitesCsv(sites: FrSite[], asOf: string) {
  const head = ["id", "technology", "mw", "commissioned", "municipality", "department_code", "department", "region", "substation", "voltage"] as const;
  const esc = (v: unknown) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const body = sites.map((s) => head.map((h) => esc(s[h])).join(","));
  const url = URL.createObjectURL(new Blob([[head.join(","), ...body].join("\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `wattlas-fr-sites-${asOf}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function SitesTable({ sites, n }: { sites: FrSite[]; n: number }) {
  return (
    <div className="overflow-x-auto rounded-[16px] border border-rule bg-paper">
      <table className="figures w-full text-[13px]">
        <thead className="bg-surface text-left text-ink-muted">
          <tr><th className="px-3 py-2">Commissioned</th><th className="px-3 py-2">Technology</th><th className="px-3 py-2 text-right">MW</th><th className="px-3 py-2">Commune</th><th className="px-3 py-2">Department</th><th className="px-3 py-2">Grid</th></tr>
        </thead>
        <tbody>
          {sites.slice(0, n).map((s) => (
            <tr key={s.id} className="border-t border-rule">
              <td className="whitespace-nowrap px-3 py-1.5">{frDate(s.commissioned)}</td>
              <td className="whitespace-nowrap px-3 py-1.5"><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: frColor(s.technology) }} />{FR_LABEL[s.technology]}</td>
              <td className="px-3 py-1.5 text-right font-semibold">{s.mw.toLocaleString("en-GB", { maximumFractionDigits: 1 })}</td>
              <td className="px-3 py-1.5">{s.municipality ?? "–"}</td>
              <td className="whitespace-nowrap px-3 py-1.5">{s.department} ({s.department_code})</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-ink-muted">{[s.voltage, s.substation].filter(Boolean).join(" · ") || "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SitesSection({ sites, asOf, minMw, src }: { sites: FrSite[]; asOf: string; minMw: number; src: string }) {
  const [n, setN] = useState(25);
  const y = Number(asOf.slice(0, 4)) - 1;
  const recent = sites.filter((s) => s.commissioned >= `${y}-01-01`);
  return (
    <FrSection id="sites" eyebrow="Sites" title={`${recent.length.toLocaleString("en-GB")} sites of ${minMw} MW and more went online since January ${y}`} lead="Newest first. No names: the register withholds most site names and gives no operator." source={src}>
      <SitesTable sites={sites} n={n} />
      <div className="mt-3 flex flex-wrap gap-2">
        {n < sites.length && <button type="button" onClick={() => setN(n + 50)} className="rounded-full border border-rule px-4 py-1.5 text-sm font-semibold">Show 50 more</button>}
        <button type="button" onClick={() => sitesCsv(sites, asOf)} className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper">Download all {sites.length.toLocaleString("en-GB")} as CSV</button>
      </div>
    </FrSection>
  );
}
