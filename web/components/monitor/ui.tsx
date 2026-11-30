"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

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
  const order = useOrder(id);
  if (!visible) return null;
  const icon = iconFor(eyebrow, id);
  return (
    <section
      id={id}
      className="tinted scroll-mt-28 my-6 rounded-[28px] px-4 py-8 sm:my-8 sm:px-10 sm:py-12"
      style={{ ["--tint" as string]: tintFor(icon), order }}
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

/** Order of sections inside MoreAnalyses (IPP priority); Section reads it. */
const OrderContext = createContext<string[] | null>(null);
function useOrder(id: string): number | undefined {
  const o = useContext(OrderContext);
  if (!o) return undefined;
  const k = o.indexOf(id);
  return k < 0 ? o.length : k;
}

/** Deeper analyses at the end of a page, always shown, sorted by what an IPP
 * needs first, with an index that says why each one matters. */
export function MoreAnalyses({ ids, titles, why = {}, children }: { ids: string[]; titles: string[]; why?: Record<string, string>; children: ReactNode }) {
  return (
    <OrderContext.Provider value={ids}>
      <section id="more" className="scroll-mt-28 pt-10">
        <div className="brand-hero rounded-[28px] p-6 text-brand-ink sm:p-10">
          <div className="flex items-center gap-4">
            <span className="rounded-[26px] bg-white p-1"><IconBlob name="players" size="lg" /></span>
            <div>
              <p className="text-sm font-bold text-lime">For developers and IPPs</p>
              <h2 className="mt-1 text-3xl leading-[1.02] sm:text-5xl">Deeper analyses</h2>
            </div>
          </div>
          <ol className="mt-6 grid gap-2 sm:grid-cols-2">
            {ids.map((id, k) => (
              <li key={id}>
                <a href={`#${id}`} className="flex gap-3 rounded-[16px] bg-white/[0.07] p-3 hover:bg-white/[0.12]">
                  <span className="figures flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime text-sm font-bold text-brand">{k + 1}</span>
                  <span>
                    <span className="block font-bold">{titles[k]}</span>
                    {why[id] && <span className="block text-sm text-brand-muted">{why[id]}</span>}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-col [&>*]:order-[90]">{children}</div>
      </section>
    </OrderContext.Provider>
  );
}
