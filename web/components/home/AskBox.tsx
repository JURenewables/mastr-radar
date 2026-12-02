"use client";

// Ask box: points to the matching analyses at once; when Claude is configured
// (/api/ask), it also answers with live figures from the site's MCP server.
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { matchAsk, type AskEntry } from "@/lib/askIndex";

const EXAMPLES = [
  "Is Germany on track for 115 GW onshore wind by 2030?",
  "Where are new data centres being built?",
  "Who wins the most onshore wind auctions?",
  "How much electricity will heat pumps need?",
];

// Markdown links [text](/path) → links; everything else stays text.
function render(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push(text.slice(last, m.index).replace(/\*\*/g, ""));
    out.push(<Link key={m.index} href={m[2]} className="font-semibold text-lime underline underline-offset-2">{m[1]}</Link>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last).replace(/\*\*/g, ""));
  return out;
}

export function AskBox({ examples = true }: { examples?: boolean }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<AskEntry[] | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [trace, setTrace] = useState<{ name: string; input: Record<string, unknown> }[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/ask").then((r) => r.json()).then((d) => setEnabled(Boolean(d.enabled))).catch(() => setEnabled(false));
  }, []);

  async function ask(text: string) {
    const t = text.trim();
    if (!t) return;
    setQ(t);
    setHits(matchAsk(t));
    setAnswer(null);
    setTrace([]);
    setFiles([]);
    setNote(null);
    if (!enabled) return;
    setBusy(true);
    try {
      const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: t }) });
      const d = await r.json();
      if (r.ok) {
        setAnswer(d.answer);
        setTrace(d.trace ?? []);
        setFiles(d.files ?? []);
      } else setNote(d.error === "daily_limit" ? "Today's question budget is used up; here are the matching analyses." : r.status === 429 ? "Too many questions in a minute; try again shortly." : "Claude is not available right now; here are the matching analyses.");
    } catch {
      setNote("Claude is not available right now; here are the matching analyses.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[24px] border border-white/15 bg-white/[0.06] p-4 backdrop-blur-sm sm:p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
        className="flex items-center gap-2 rounded-full bg-white px-2 py-1.5 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.5)]"
      >
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden className="ml-2 shrink-0 text-[#0e9f6e]">
          <path d="M10 2l1.8 4.7L16.5 8.5l-4.7 1.8L10 15l-1.8-4.7L3.5 8.5l4.7-1.8z" fill="currentColor" />
        </svg>
        <label htmlFor="ask" className="sr-only">Ask about Germany&rsquo;s energy transition</label>
        <input
          id="ask"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={400}
          placeholder={enabled ? "Ask Claude about Germany's renewables, grid, auctions…" : "Ask a question; we point you to the analysis"}
          className="min-w-0 flex-1 bg-transparent px-1 py-2 text-[15px] text-[#0c1716] placeholder:text-[#56645f] focus:outline-none"
        />
        <button type="submit" disabled={busy} className="shrink-0 rounded-full bg-[#072826] px-4 py-2 text-sm font-bold text-[#a3e635] disabled:opacity-60">
          {busy ? "Thinking…" : "Ask"}
        </button>
      </form>
      {!hits && examples && (
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={() => void ask(x)} className="rounded-full border border-white/20 px-3 py-1 text-xs text-brand-muted hover:bg-white/10 hover:text-brand-ink">
              {x}
            </button>
          ))}
        </div>
      )}
      {(answer || busy) && (
        <div className="mt-4 rounded-[18px] bg-black/25 p-4 text-sm leading-relaxed text-brand-ink" aria-live="polite">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-lime">Claude, with live Wattlas data</p>
          {busy ? <p className="text-brand-muted">Looking it up in the data…</p> : <p className="whitespace-pre-line">{render(answer!)}</p>}
          {!busy && (
            <details className="mt-3 text-xs text-brand-muted">
              <summary className="cursor-pointer select-none">
                How Claude got this: {trace.length ? `${trace.length} data ${trace.length === 1 ? "lookup" : "lookups"}` : "no data lookup (treat with care)"}
              </summary>
              <ul className="mt-2 space-y-1">
                {trace.map((t, i) => (
                  <li key={i} className="font-mono text-[11px]">
                    {t.name}({Object.entries(t.input ?? {}).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ")})
                  </li>
                ))}
              </ul>
              {files.length > 0 && (
                <p className="mt-2">
                  Data read:{" "}
                  {files.map((f, i) => (
                    <span key={f}>
                      {i > 0 && ", "}
                      <a href={f.replace("https://mastr-radar.vercel.app", "")} className="underline">{f.split("/data/")[1]}</a>
                    </span>
                  ))}
                </p>
              )}
              <p className="mt-2">
                Answers can be wrong.{" "}
                <a
                  href={`https://github.com/JURenewables/mastr-radar/issues/new?title=${encodeURIComponent("Ask: wrong answer")}&body=${encodeURIComponent(`Question: ${q}\n\nWhat was wrong:\n`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Report a wrong answer
                </a>
                {" · "}
                <a href="/built#evals" className="underline">How we test this</a>
              </p>
            </details>
          )}
        </div>
      )}
      {note && <p className="mt-3 text-xs text-brand-muted">{note}</p>}
      {hits && (
        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-muted">{hits.length ? "Where this is analysed" : "No direct match; start here"}</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {(hits.length ? hits : matchAsk("map build-out capacity")).map((h) => (
              <li key={h.href}>
                <Link href={h.href} className="group block h-full rounded-[16px] border border-white/15 px-3 py-2.5 text-sm font-semibold text-brand-ink hover:bg-white/10">
                  {h.title} <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
