"use client";

// One datasheet as a table: search, filter per column, sort, choose columns,
// then download exactly the filtered rows as CSV.
import { useEffect, useMemo, useState } from "react";

import { Loading } from "@/components/monitor/ui";
import { SHEETS, downloadCsv, type Rows } from "@/lib/datasheets";

type Filter = { kind: "set"; values: string[] } | { kind: "range"; min: string; max: string };
const SHOW = 200;

const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const fmt = (v: unknown) => (v == null ? "" : typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString("en-GB") : v.toLocaleString("en-GB", { maximumFractionDigits: 3 })) : String(v));

export function SheetTable({ id, version }: { id: string; version: string }) {
  const sheet = SHEETS.find((s) => s.id === id)!;
  const [data, setData] = useState<Rows | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<number, Filter>>({});
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [fq, setFq] = useState("");

  useEffect(() => {
    fetch(`/data/${sheet.file}?v=${version}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setData(sheet.build(d)))
      .catch(() => setFailed(true));
  }, [sheet, version]);

  const cols = useMemo(() => {
    if (!data) return [];
    return data.header.map((h, i) => {
      const vals = data.rows.map((r) => r[i]).filter((v) => v != null && v !== "");
      const numeric = vals.length > 0 && vals.every(isNum);
      const uniq = [...new Set(vals.map(String))].sort((a, b) => a.localeCompare(b));
      return { h, i, numeric, uniq: !numeric && uniq.length <= 500 ? uniq : null };
    });
  }, [data]);

  const rows = useMemo(() => {
    if (!data) return [];
    const ql = q.trim().toLowerCase();
    let rs = data.rows.filter((r) => {
      if (ql && !r.some((v) => v != null && String(v).toLowerCase().includes(ql))) return false;
      for (const [k, f] of Object.entries(filters)) {
        const v = r[Number(k)];
        if (f.kind === "set" && f.values.length && !f.values.includes(String(v ?? ""))) return false;
        if (f.kind === "range") {
          if (f.min !== "" && !(isNum(v) && (v as number) >= Number(f.min))) return false;
          if (f.max !== "" && !(isNum(v) && (v as number) <= Number(f.max))) return false;
        }
      }
      return true;
    });
    if (sort) rs = rs.slice().sort((a, b) => {
      const x = a[sort.col], y = b[sort.col];
      if (x == null) return 1;
      if (y == null) return -1;
      return (isNum(x) && isNum(y) ? (x as number) - (y as number) : String(x).localeCompare(String(y))) * sort.dir;
    });
    return rs;
  }, [data, q, filters, sort]);

  if (failed) return <p className="py-8 text-ink-muted">This datasheet is not available yet; it is built with the next daily update.</p>;
  if (!data) return <Loading height={400} />;
  const visible = cols.filter((c) => !hidden.has(c.i));
  const active = Object.values(filters).filter((f) => (f.kind === "set" ? f.values.length > 0 : f.min !== "" || f.max !== "")).length;
  const setF = (i: number, f: Filter | null) => setFilters((m) => { const n = { ...m }; if (f) n[i] = f; else delete n[i]; return n; });
  const download = () => downloadCsv(`wattlas-${sheet.id}-${version}${active || q ? "-filtered" : ""}.csv`, sheet.title, version, visible.map((c) => c.h), rows.map((r) => visible.map((c) => r[c.i])));

  return (
    <div>
      <div className="sticky top-16 z-10 -mx-1 flex flex-wrap items-center gap-2 rounded-[16px] border border-rule bg-paper p-2 shadow-sm">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all columns…" className="min-w-0 flex-1 rounded-full border border-rule bg-surface px-3 py-1.5 text-sm" />
        <span className="figures text-sm text-ink-muted">{rows.length.toLocaleString("en-GB")} of {data.rows.length.toLocaleString("en-GB")} rows · {visible.length} columns</span>
        {(active > 0 || q) && <button type="button" onClick={() => { setFilters({}); setQ(""); }} className="rounded-full border border-rule px-3 py-1 text-sm">Clear filters</button>}
        <button type="button" onClick={download} disabled={!rows.length} className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper disabled:opacity-50">Download CSV ({rows.length.toLocaleString("en-GB")})</button>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold">Columns ({visible.length} of {cols.length})</summary>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {cols.map((c) => (
            <label key={c.i} className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[12px] ${hidden.has(c.i) ? "border-rule text-ink-muted line-through" : "border-ink"}`}>
              <input type="checkbox" className="sr-only" checked={!hidden.has(c.i)} onChange={() => setHidden((s) => { const n = new Set(s); if (n.has(c.i)) n.delete(c.i); else n.add(c.i); return n; })} />
              {c.h}
            </label>
          ))}
        </div>
      </details>

      <div className="mt-3 overflow-x-auto rounded-[16px] border border-rule">
        <table className="w-full text-left text-[12px]">
          <thead className="bg-surface">
            <tr>
              {visible.map((c) => {
                const f = filters[c.i];
                const on = f && (f.kind === "set" ? f.values.length > 0 : f.min !== "" || f.max !== "");
                return (
                  <th key={c.i} className="relative whitespace-nowrap border-b border-rule px-2 py-1.5 align-top font-semibold">
                    <button type="button" onClick={() => setSort((s) => (s?.col === c.i ? (s.dir === 1 ? { col: c.i, dir: -1 } : null) : { col: c.i, dir: 1 }))} className="hover:underline">
                      {c.h}{sort?.col === c.i ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                    </button>
                    <button type="button" aria-label={`Filter ${c.h}`} onClick={() => { setOpen(open === c.i ? null : c.i); setFq(""); }} className={`ml-1 rounded px-1 ${on ? "bg-accent text-white" : "text-ink-muted"}`}>▾</button>
                    {open === c.i && (
                      <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-[12px] border border-rule bg-paper p-2 font-normal shadow-lg">
                        {c.numeric ? (
                          <div className="flex items-center gap-1">
                            <input type="number" placeholder="min" value={f?.kind === "range" ? f.min : ""} onChange={(e) => setF(c.i, { kind: "range", min: e.target.value, max: f?.kind === "range" ? f.max : "" })} className="w-full rounded border border-rule px-1.5 py-1" />
                            <span>–</span>
                            <input type="number" placeholder="max" value={f?.kind === "range" ? f.max : ""} onChange={(e) => setF(c.i, { kind: "range", min: f?.kind === "range" ? f.min : "", max: e.target.value })} className="w-full rounded border border-rule px-1.5 py-1" />
                          </div>
                        ) : c.uniq ? (
                          <div>
                            {c.uniq.length > 12 && <input value={fq} onChange={(e) => setFq(e.target.value)} placeholder="Find value…" className="mb-1 w-full rounded border border-rule px-1.5 py-1" />}
                            <div className="max-h-56 overflow-y-auto">
                            {c.uniq.filter((u) => !fq || u.toLowerCase().includes(fq.toLowerCase())).slice(0, 200).map((u) => {
                              const vals = f?.kind === "set" ? f.values : [];
                              return (
                                <label key={u} className="flex cursor-pointer items-center gap-1.5 py-0.5">
                                  <input type="checkbox" checked={vals.includes(u)} onChange={() => setF(c.i, { kind: "set", values: vals.includes(u) ? vals.filter((x) => x !== u) : [...vals, u] })} />
                                  <span className="truncate">{u}</span>
                                </label>
                              );
                            })}
                            </div>
                          </div>
                        ) : (
                          <p className="text-ink-muted">Many different values: use the search box.</p>
                        )}
                        <div className="mt-2 flex justify-between">
                          <button type="button" onClick={() => setF(c.i, null)} className="text-[11px] underline">Reset</button>
                          <button type="button" onClick={() => setOpen(null)} className="text-[11px] font-semibold">Done</button>
                        </div>
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, SHOW).map((r, k) => (
              <tr key={k} className="border-b border-rule/60 odd:bg-paper even:bg-surface/40">
                {visible.map((c) => {
                  const v = r[c.i];
                  const url = typeof v === "string" && v.startsWith("http");
                  return <td key={c.i} className={`px-2 py-1 ${c.numeric ? "figures text-right" : ""} max-w-[260px] truncate`} title={v == null ? "" : String(v)}>{url ? <a className="underline" href={v as string} target="_blank" rel="noreferrer">link</a> : fmt(v)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOW && <p className="mt-2 text-[12px] text-ink-muted">Showing the first {SHOW} rows; the download contains all {rows.length.toLocaleString("en-GB")}.</p>}
      <p className="mt-3 text-[12px] text-ink-muted">Source file: <a className="underline" href={`/data/${sheet.file}`}>/data/{sheet.file}</a> · Marktstammdatenregister and Bundesnetzagentur, © Bundesnetzagentur, DL-DE-BY-2.0; data as of {version}, processed by Wattlas. The CSV carries this line.</p>
    </div>
  );
}
