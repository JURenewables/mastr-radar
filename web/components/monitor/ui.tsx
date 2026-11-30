"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { IconBlob, iconFor, tintFor } from "@/components/home/Illustrations";

/** Fold switch: in "main" the listed section ids are hidden; in "more" only they show.
 * Lets a page move sections into MoreAnalyses without rewriting its components. */
const FoldContext = createContext<{ mode: "main" | "more"; ids: string[] } | null>(null);
export function Fold({ mode, ids, children }: { mode: "main" | "more"; ids: string[]; children: ReactNode }) {
  return <FoldContext.Provider value={{ mode, ids }}>{children}</FoldContext.Provider>;
}
/** True when the section with this id should render under the current Fold. */
export function useFoldVisible(id: string): boolean {
  const f = useContext(FoldContext);
  if (!f) return true;
  return f.mode === "main" ? !f.ids.includes(id) : f.ids.includes(id);
}
/** Wrapper for custom (non-Section) blocks that should follow the Fold too. */
export function FoldGate({ id, children }: { id: string; children: ReactNode }) {
  return useFoldVisible(id) ? <>{children}</> : null;
}

/** One monitor section: eyebrow, finding as headline, subtitle, content, source. */
export function Section({
  id,
  eyebrow,
  title,
  subtitle,
  note,
  asOf,
  source,
  takeaways = [],
  caveats = [],
  children,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  subtitle?: ReactNode;
  note?: ReactNode;
  asOf: string;
  /** Replaces the default MaStR source line. */
  source?: ReactNode;
  takeaways?: ReactNode[];
  caveats?: ReactNode[];
  children: ReactNode;
}) {
  const visible = useFoldVisible(id);
  if (!visible) return null;
  const icon = iconFor(eyebrow, id);
  return (
    <section
      id={id}
      className="tinted scroll-mt-28 my-6 rounded-[28px] px-4 py-8 sm:my-8 sm:px-10 sm:py-12"
      style={{ ["--tint" as string]: tintFor(icon) }}
    >
      <div className="flex items-center gap-3">
        <IconBlob name={icon} size="sm" />
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{eyebrow}</p>
      </div>
      {typeof title === "string" && title.includes("; ") ? (
        <>
          <h2 className="mt-4 max-w-3xl text-3xl leading-[1.08] sm:text-[2.6rem]">{title.slice(0, title.indexOf("; "))}</h2>
          <p className="mt-2 max-w-2xl text-lg font-semibold leading-snug text-ink-muted">{title.slice(title.indexOf("; ") + 2).replace(/^./, (c) => c.toUpperCase())}</p>
        </>
      ) : (
        <h2 className="mt-4 max-w-3xl text-3xl leading-[1.08] sm:text-[2.6rem]">{title}</h2>
      )}
      {subtitle && <Explain className="mt-3 max-w-2xl">{subtitle}</Explain>}
      <div className="mt-7">{children}</div>
      <Takeaways points={takeaways} caveats={caveats} />
      <p className="mt-5 text-xs text-ink-muted">
        {note && <>{note} </>}
        {source ?? <>Source: Marktstammdatenregister, as of {asOf}.</>}
      </p>
    </section>
  );
}

/** Pill switch for 2–5 options. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; swatch?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="scroll-row inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-rule bg-surface p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
            value === o.value ? "bg-ink text-paper" : "text-ink-muted hover:text-ink"
          }`}
        >
          {o.swatch && (
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: o.swatch }} />
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Big-number tile. */
export function Stat({ label, value, sub, swatch }: { label: string; value: string; sub?: string; swatch?: string }) {
  return (
    <div className="rounded-[20px] bg-paper p-5 shadow-[0_1px_0_var(--rule)]">
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        {swatch && <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: swatch }} />}
        {label}
      </p>
      <p className="figures mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{value}</p>
      {sub && <p className="figures mt-1 text-sm text-ink-muted">{sub}</p>}
    </div>
  );
}

export function Loading({ height = 280 }: { height?: number }) {
  return (
    <div
      style={{ height }}
      className="flex items-center justify-center rounded-[20px] bg-surface text-sm text-ink-muted"
    >
      Loading…
    </div>
  );
}

/** Two lines of text with a "more" link (keeps pages scannable). */
export function Clamp({ children, className = "", lines = 2 }: { children: ReactNode; className?: string; lines?: 2 | 3 }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <p className={open ? "" : lines === 2 ? "line-clamp-2" : "line-clamp-3"}>{children}</p>
      <button type="button" onClick={() => setOpen(!open)} className="mt-0.5 text-xs font-semibold text-accent hover:underline">
        {open ? "less" : "more"}
      </button>
    </div>
  );
}

/** Background text, folded: one tap shows it. Keeps pages visual first. */
export function Explain({ children, className = "", label = "What am I looking at?" }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-ink/[0.06] px-3 py-1 text-xs font-semibold text-ink-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-white">i</span>
        {label}
        <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="mt-2 text-ink-muted">{children}</div>
    </details>
  );
}

/** Key points and caveats under a chart, folded away by default: the headline
 * states the finding, the chart shows it; details are one tap away. */
export function Takeaways({ points, caveats = [] }: { points: ReactNode[]; caveats?: ReactNode[] }) {
  const pts = points.filter(Boolean);
  if (!pts.length && !caveats.length) return null;
  const label = [pts.length ? `${pts.length} key ${pts.length === 1 ? "point" : "points"}` : "", caveats.length ? `${caveats.length} ${caveats.length === 1 ? "caveat" : "caveats"}` : ""].filter(Boolean).join(" · ");
  return (
    <details className="group mt-5 rounded-[16px] border border-rule">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold text-ink-muted hover:text-ink [&::-webkit-details-marker]:hidden">
        <span>Details: {label}</span>
        <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="grid gap-4 px-4 pb-4 sm:grid-cols-[3fr_2fr]">
        {pts.length > 0 && (
          <ul className="space-y-2 text-sm">
            {pts.map((p, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        )}
        {caveats.length > 0 && (
          <ul className="space-y-2 text-sm text-ink-muted">
            {caveats.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

/** Chapter opener in a storyline page. */
export function Chapter({ id, n, title, children }: { id: string; n: number; title: string; children: ReactNode }) {
  return (
    <div id={id} className="brand-hero scroll-mt-28 mt-10 rounded-[28px] p-6 text-brand-ink sm:p-10">
      <div className="flex items-center gap-4">
        <span className="rounded-[26px] bg-white p-1"><IconBlob name={iconFor(title, id)} size="lg" /></span>
        <div>
          <p className="figures text-sm font-bold text-lime">Chapter {n}</p>
          <h2 className="mt-1 max-w-3xl text-3xl leading-[1.02] sm:text-5xl">{title}</h2>
        </div>
      </div>
      <Explain className="chapter-explain mt-4 max-w-2xl text-lg">{children}</Explain>
    </div>
  );
}

/** Deeper analyses folded into one block at the end of a page. Charts mount only
 * when opened; a link to one of `ids` (#hash) opens the block and scrolls there. */
export function MoreAnalyses({ ids, titles, children }: { ids: string[]; titles: string[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => {
      const h = window.location.hash.slice(1);
      if (h && ids.includes(h)) {
        setOpen(true);
        setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: "smooth" }), 400);
      }
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [ids]);
  return (
    <section id="more" className="scroll-mt-28 border-t-4 border-ink py-10">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start justify-between gap-4 text-left">
        <span>
          <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-accent">More analyses</span>
          <span className="mt-2 block text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">{titles.length} deeper looks</span>
          <span className="mt-1 block text-sm text-ink-muted">{titles.join(" · ")}</span>
        </span>
        <span aria-hidden className={`mt-8 shrink-0 rounded-full border border-rule px-3 py-1 text-sm font-semibold ${open ? "bg-surface" : ""}`}>{open ? "Close" : "Open"}</span>
      </button>
      {open && <div className="mt-4">{children}</div>}
    </section>
  );
}
