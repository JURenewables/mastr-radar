"use client";

import { useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { FrSection } from "@/components/fr/FranceDashboard";
import * as T from "@/components/fr/tenderCharts";
import { Loading, Segmented } from "@/components/monitor/ui";
import { FR_TENDER_SOURCE, type FrTenderFamily, type FrTenderProject, type FrTendersFile, TENDER_COLOR, TENDER_LABEL, frDate, useFranceTenders } from "@/lib/fr";

type View = "wind" | "solar_ground" | "solar_roof" | "neutral";
const VIEWS: View[] = ["wind", "solar_ground", "solar_roof", "neutral"];
const SRC = FR_TENDER_SOURCE;

export function FranceTenders({ version, initial = "wind" }: { version: string; initial?: View }) {
  const t = useFranceTenders(version);
  const [v, setV] = useState<View>(initial);
  if (t === null) return <Loading height={600} />;
  if (t === false)
    return (
      <div className="rounded-[24px] border border-rule bg-surface p-6">
        <p className="font-bold">The tender files arrive with the next data run.</p>
      </div>
    );
  return (
    <div>
      <div className="sticky top-16 z-20 -mx-1 bg-paper/90 px-1 py-2 backdrop-blur">
        <Segmented label="Tender" value={v} onChange={setV} options={VIEWS.map((x) => ({ value: x, label: TENDER_LABEL[x], swatch: TENDER_COLOR(x) }))} />
      </div>
      <Body t={t} fam={v} />
    </div>
  );
}

function Body({ t, fam }: { t: FrTendersFile; fam: FrTenderFamily }) {
  const fams = [fam];
  const c = T.competition(t, fams);
  const p = T.prices(t, fams);
  const s = T.sizes(t, fams);
  const cm = T.commitments(t, fams);
  const pa = T.parents(t, fams);
  const g = T.groups(t, fams);
  const b = T.built(t, fams);
  const cf = T.cfd(t, fams);
  const land = fam === "solar_ground" || fam === "neutral" ? T.landType(t) : null;
  const mk = fam === "wind" ? T.makers(t) : null;
  const nm = fam === "neutral" ? T.neutralMix(t) : null;
  const small = { wind: "parks under 12 MW", solar_ground: "parks under 5 MWc (CRE reserves 200 MWc per round for them)", solar_roof: "projects under 1 MWc (reserved volume of 50 MWc)", neutral: "projects under 5 MW" }[fam];
  return (
    <>
      <FrSection id="competition" eyebrow="Rounds" title={c.title} lead="Capacity bid (grey) and awarded (green) per round; the black tick is the volume called. Bids exclude duplicates and empty files." source={SRC}>
        <PlotFigure deps={[fam]} render={c.render} />
      </FrSection>

      <FrSection id="prices" eyebrow="Prices" title={p.title} lead="Capacity-weighted award price (reference price T of a 20-year contract for difference) per round; × marks the bid average; the band shows the middle half of winning bids where CRE publishes it." source={SRC} note="Individual bid prices are confidential (secret des affaires).">
        <PlotFigure deps={[fam]} render={p.render} />
      </FrSection>

      {cf && (
        <FrSection id="cfd" eyebrow="Contract for difference" title={cf.title} lead="The French CfD pays the gap between the award price and a monthly market reference, and claws back the difference when markets are higher. Here: latest award price minus the last 12 months' capture price." source={`${SRC} Capture prices: Energy-Charts (CC BY 4.0).`} note="Indicative: CRE's monthly reference M0 is a national production-weighted price close to the capture price used here.">
          <PlotFigure deps={[fam]} render={cf.render} />
        </FrSection>
      )}

      {land && (
        <FrSection id="land" eyebrow="Land type" title={land.title} lead="CRE scores ground-mounted solar by site type: degraded land (cas 3) earns points; agricultural land (cas 2 bis) is capped per round. Awards by land type, and the award price by land type." source={SRC}>
          {land.hasCounts && <PlotFigure deps={[fam, "c"]} render={land.countRender} />}
          {land.hasPrice && <div className="mt-6"><PlotFigure deps={[fam, "p"]} render={land.priceRender} /></div>}
        </FrSection>
      )}

      {nm && (
        <FrSection id="neutral" eyebrow="Technology-neutral" title={nm.title} lead="Share of awarded capacity by technology in the neutral tender." source={SRC}>
          <PlotFigure deps={[fam]} render={nm.render} />
        </FrSection>
      )}

      <FrSection id="sizes" eyebrow="Projects" title={s.title} lead={`Median awarded project per round (from CRE's winner lists), and the share of awarded capacity in ${small}.`} source={SRC}>
        <PlotFigure deps={[fam]} render={s.render} />
        <p className="mt-6 text-sm font-bold">Small projects, share of awarded MW</p>
        <PlotFigure deps={[fam, "s"]} render={s.smallRender} />
        {fam === "wind" && s.hasTurb && (
          <>
            <p className="mt-6 text-sm font-bold">Average turbine size of winners (CRE)</p>
            <PlotFigure deps={[fam, "t"]} render={s.turbRender} />
          </>
        )}
      </FrSection>

      {mk && (
        <FrSection id="makers" eyebrow="Turbine makers" title={mk.title} lead={`Share of awarded capacity by turbine maker as declared by winners (not binding). Earlier rounds: ${mk.tops.join("; ") || "shown as images only"}.`} source={SRC}>
          <PlotFigure deps={[fam]} render={mk.render} />
        </FrSection>
      )}

      {cm && (
        <FrSection id="commitments" eyebrow="Community" title={cm.title} lead="Share of winning files that commit to community financing or shared governance, the bonus criteria in CRE's scoring." source={SRC}>
          <PlotFigure deps={[fam]} render={cm.render} />
        </FrSection>
      )}

      {pa && (
        <FrSection id="parents" eyebrow="Who wins" title={pa.title} lead="Parent companies (sociétés mères) as reported by CRE: share of awarded capacity in the latest round where CRE gives figures in text." source={SRC}>
          <PlotFigure deps={[fam]} render={pa.render} />
          <div className="mt-5 overflow-x-auto rounded-[16px] border border-rule bg-paper">
            <table className="figures w-full text-[13px]">
              <thead className="bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2">Round</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Largest parents by awarded capacity (CRE)</th></tr></thead>
              <tbody>
                {[...pa.history].reverse().map((h) => (
                  <tr key={h.round} className="border-t border-rule"><td className="whitespace-nowrap px-3 py-1.5">{h.round}</td><td className="whitespace-nowrap px-3 py-1.5">{frDate(h.date)}</td><td className="px-3 py-1.5">{h.top.map(([n, s]) => `${n} ${s}%`).join(" · ")}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </FrSection>
      )}

      {g && (
        <FrSection id="groups" eyebrow="Groups by project company" title={g.title} lead="Groups recognisable from the project-company names in CRE's winner lists (e.g. URBA nnn = Urbasolar, GDSOL nn = Générale du Solaire). Most French project companies are named after the site, so this view is partial; CRE's parent shares above are authoritative." source={SRC}>
          <PlotFigure deps={[fam]} render={g.render} />
        </FrSection>
      )}

      <FrSection id="built" eyebrow="From award to grid" title={b.title} lead="Awarded projects linked to a register site: the commune named in the project and a matching size, or a unique exact size commissioned after the award. A lower bound: most project names carry no place, and recent rounds are still being built." source={`${SRC} Register: RTE/ODRÉ (Licence Ouverte 2.0).`}>
        <PlotFigure deps={[fam]} render={b.render} />
      </FrSection>

      <Winners t={t} fam={fam} />
    </>
  );
}

function Winners({ t, fam }: { t: FrTendersFile; fam: FrTenderFamily }) {
  const [q, setQ] = useState("");
  const [n, setN] = useState(30);
  const rows = useMemo(() => {
    const k = q.trim().toLowerCase();
    return t.projects.filter((p) => p.family === fam && (!k || `${p.project} ${p.company} ${p.group ?? ""} ${p.match?.municipality ?? ""}`.toLowerCase().includes(k))).sort((a, b) => (a.result_date < b.result_date ? 1 : a.result_date > b.result_date ? -1 : a.rank - b.rank));
  }, [t, fam, q]);
  const csv = () => {
    const head = ["tender", "round", "result_date", "rank", "mw", "technology", "project", "company", "group", "register_municipality", "register_department", "commissioned", "match_method"];
    const esc = (v: unknown) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const body = rows.map((p: FrTenderProject) => [TENDER_LABEL[p.family], p.period, p.result_date, p.rank, p.mw, p.technology, p.project, p.company, p.group, p.match?.municipality, p.match?.department_code, p.match?.commissioned, p.match?.method].map(esc).join(","));
    const url = URL.createObjectURL(new Blob([[head.join(","), ...body].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `wattlas-fr-tender-winners-${fam}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <FrSection id="winners" eyebrow="Winner lists" title={`${rows.length.toLocaleString("en-GB")} winning projects of ${t.name_min_mw} MW and more`} lead={`As listed by CRE (project company = the bidding SPV). Smaller projects (${t.small_projects.count} awards, ${Math.round(t.small_projects.mw)} MW across all tenders) are counted but not named.`} source={SRC} note="Names as printed in the CRE reports; line breaks in the PDFs can leave small errors.">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search project, company, group or commune" className="mb-3 w-full rounded-full border border-rule bg-paper px-4 py-2 text-sm" />
      <div className="overflow-x-auto rounded-[16px] border border-rule bg-paper">
        <table className="figures w-full text-[13px]">
          <thead className="bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2">Round</th><th className="px-3 py-2 text-right">MW</th><th className="px-3 py-2">Project</th><th className="px-3 py-2">Project company</th><th className="px-3 py-2">Group</th><th className="px-3 py-2">In the register</th></tr></thead>
          <tbody>
            {rows.slice(0, n).map((p) => (
              <tr key={`${p.family}${p.period}-${p.rank}-${p.project}`} className="border-t border-rule">
                <td className="whitespace-nowrap px-3 py-1.5">{p.period} · {frDate(p.result_date)}</td>
                <td className="px-3 py-1.5 text-right font-semibold">{p.mw.toLocaleString("en-GB", { maximumFractionDigits: 2 })}</td>
                <td className="px-3 py-1.5">{p.project || "–"}{fam === "neutral" ? <span className="text-ink-muted"> ({p.technology})</span> : null}</td>
                <td className="px-3 py-1.5">{p.company || "–"}</td>
                <td className="px-3 py-1.5">{p.group ?? <span className="text-ink-muted">–</span>}</td>
                <td className="px-3 py-1.5 text-ink-muted">{p.match ? `${p.match.municipality ?? ""} (${p.match.department_code ?? ""}), ${frDate(p.match.commissioned)}${p.match.method === "unique_size" ? " · by size" : ""}` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {n < rows.length && <button type="button" onClick={() => setN(n + 50)} className="rounded-full border border-rule px-4 py-1.5 text-sm font-semibold">Show 50 more</button>}
        <button type="button" onClick={csv} className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper">Download {rows.length.toLocaleString("en-GB")} as CSV</button>
      </div>
    </FrSection>
  );
}
