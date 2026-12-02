// Cover scene per report: cartoon icon cards in the landing-page style that
// hint at the report's contents. Keyed by "series:theme".
import { TileIcon } from "@/components/home/Illustrations";

interface Card { icon: string; label: string; x: number; y: number; r: number; size?: number; accent?: boolean; value?: string; mini?: "bars" | "line" | "pct" | "deal" | "pin" | "clock" }

const SCENES: Record<string, Card[]> = {
  "wind:full": [
    { icon: "map", label: "Sites", x: 6, y: 8, r: -6, mini: "pin" },
    { icon: "tag", label: "Prices", x: 52, y: 2, r: 5, mini: "bars", accent: true },
    { icon: "costs", label: "Returns", x: 58, y: 50, r: -4, mini: "pct" },
    { icon: "players", label: "Winners", x: 8, y: 56, r: 4, mini: "deal" },
    { icon: "wind", label: "", x: 36, y: 30, r: 0, size: 1.5 },
  ],
  "wind:market": [
    { icon: "tag", label: "Award price", x: 4, y: 6, r: -5, mini: "bars", accent: true },
    { icon: "chart", label: "Merit order", x: 54, y: 4, r: 6, mini: "line" },
    { icon: "map", label: "Sites", x: 56, y: 54, r: -4, mini: "pin" },
    { icon: "wind", label: "", x: 18, y: 50, r: 0, size: 1.4 },
  ],
  "wind:economics": [
    { icon: "costs", label: "Capex", x: 4, y: 8, r: -6, mini: "bars" },
    { icon: "outlook", label: "IRR vs hurdle", x: 50, y: 2, r: 5, mini: "pct", accent: true },
    { icon: "chart", label: "Sensitivities", x: 54, y: 54, r: -3, mini: "line" },
    { icon: "wind", label: "", x: 14, y: 52, r: 0, size: 1.3 },
  ],
  "wind:players": [
    { icon: "players", label: "Winners", x: 4, y: 6, r: -5, mini: "bars", accent: true },
    { icon: "tag", label: "Deals", x: 52, y: 4, r: 6, mini: "deal" },
    { icon: "person", label: "Buyers", x: 56, y: 54, r: -4, mini: "line" },
    { icon: "hubs", label: "", x: 16, y: 52, r: 0, size: 1.3 },
  ],
  "wind:execution": [
    { icon: "repower", label: "Build-out", x: 4, y: 6, r: -5, mini: "clock" },
    { icon: "grid", label: "Grid", x: 52, y: 4, r: 6, mini: "line" },
    { icon: "wind", label: "Turbines", x: 56, y: 54, r: -4, mini: "bars", accent: true },
    { icon: "outlook", label: "", x: 16, y: 52, r: 0, size: 1.3 },
  ],
  "solar:full": [
    { icon: "map", label: "Sites", x: 6, y: 8, r: -6, mini: "pin" },
    { icon: "tag", label: "Prices", x: 52, y: 2, r: 5, mini: "bars", accent: true },
    { icon: "battery", label: "Innovation", x: 58, y: 50, r: -4, mini: "line" },
    { icon: "players", label: "Winners", x: 8, y: 56, r: 4, mini: "deal" },
    { icon: "solar", label: "", x: 36, y: 30, r: 0, size: 1.5 },
  ],
  "solar:market": [
    { icon: "tag", label: "Award price", x: 4, y: 6, r: -5, mini: "bars", accent: true },
    { icon: "battery", label: "Solar + storage", x: 54, y: 4, r: 6, mini: "line" },
    { icon: "map", label: "Sites", x: 56, y: 54, r: -4, mini: "pin" },
    { icon: "solar", label: "", x: 18, y: 50, r: 0, size: 1.4 },
  ],
  "solar:economics": [
    { icon: "costs", label: "Capex", x: 4, y: 8, r: -6, mini: "bars" },
    { icon: "outlook", label: "IRR vs hurdle", x: 50, y: 2, r: 5, mini: "pct", accent: true },
    { icon: "chart", label: "Capture rate", x: 54, y: 54, r: -3, mini: "line" },
    { icon: "solar", label: "", x: 14, y: 52, r: 0, size: 1.3 },
  ],
  "solar:players": [
    { icon: "players", label: "Winners", x: 4, y: 6, r: -5, mini: "bars", accent: true },
    { icon: "tag", label: "Deals", x: 52, y: 4, r: 6, mini: "deal" },
    { icon: "wind", label: "Wind players", x: 56, y: 54, r: -4, mini: "line" },
    { icon: "solar", label: "", x: 16, y: 52, r: 0, size: 1.3 },
  ],
  "solar:execution": [
    { icon: "repower", label: "Build-out", x: 4, y: 6, r: -5, mini: "clock" },
    { icon: "grid", label: "Grid level", x: 52, y: 4, r: 6, mini: "bars" },
    { icon: "outlook", label: "Next rounds", x: 56, y: 54, r: -4, mini: "line", accent: true },
    { icon: "solar", label: "", x: 16, y: 52, r: 0, size: 1.3 },
  ],
  "grid:full": [
    { icon: "grid", label: "Grid operators", x: 4, y: 6, r: -5, mini: "bars" },
    { icon: "chart", label: "Redispatch", x: 52, y: 2, r: 6, mini: "line", accent: true },
    { icon: "dc", label: "Data centres", x: 56, y: 52, r: -4, mini: "pin" },
    { icon: "battery", label: "Storage", x: 6, y: 58, r: 4, mini: "deal" },
    { icon: "hubs", label: "", x: 36, y: 30, r: 0, size: 1.5 },
  ],
  "transactions:full": [
    { icon: "players", label: "Sellers", x: 4, y: 6, r: -5, mini: "bars" },
    { icon: "tag", label: "€m per MW", x: 52, y: 2, r: 6, mini: "pct", value: "1.2–1.7", accent: true },
    { icon: "person", label: "Buyers", x: 56, y: 52, r: -4, mini: "deal" },
    { icon: "map", label: "Entries & exits", x: 6, y: 58, r: 4, mini: "line" },
    { icon: "tag", label: "", x: 36, y: 30, r: 0, size: 1.5 },
  ],
  "france-tenders:wind": [
    { icon: "chart", label: "Bids vs volume", x: 4, y: 6, r: -5, mini: "bars" },
    { icon: "tag", label: "Award €/MWh", x: 54, y: 2, r: 6, mini: "line" },
    { icon: "players", label: "Parent companies", x: 56, y: 52, r: -4, mini: "bars" },
    { icon: "wind", label: "Turbines", x: 6, y: 58, r: 4, mini: "pct", value: "4.1 MW", accent: true },
    { icon: "wind", label: "", x: 36, y: 30, r: 0, size: 1.5 },
  ],
  "france-tenders:solar": [
    { icon: "chart", label: "Bids vs volume", x: 4, y: 6, r: -5, mini: "bars" },
    { icon: "tag", label: "Award €/MWh", x: 54, y: 2, r: 6, mini: "line" },
    { icon: "map", label: "Land type", x: 56, y: 52, r: -4, mini: "pct", value: "cas 3", accent: true },
    { icon: "players", label: "Parent companies", x: 6, y: 58, r: 4, mini: "bars" },
    { icon: "solar", label: "", x: 36, y: 30, r: 0, size: 1.5 },
  ],
  "france:full": [
    { icon: "solar", label: "Solar build-out", x: 4, y: 6, r: -5, mini: "bars" },
    { icon: "map", label: "Departments", x: 54, y: 2, r: 6, mini: "line" },
    { icon: "wind", label: "Capacity factor", x: 56, y: 52, r: -4, mini: "pct", value: "22%", accent: true },
    { icon: "chart", label: "Capture prices", x: 6, y: 58, r: 4, mini: "line" },
    { icon: "map", label: "", x: 36, y: 30, r: 0, size: 1.5 },
  ],
};

function Mini({ kind, value }: { kind: NonNullable<Card["mini"]>; value?: string }) {
  const c = "currentColor";
  if (kind === "bars") return <svg viewBox="0 0 60 24" className="h-5 w-14">{[6, 12, 9, 18, 14].map((h, i) => <rect key={i} x={i * 12 + 1} y={24 - h} width="8" height={h} rx="2" fill={i === 3 ? "var(--lime)" : c} opacity={i === 3 ? 1 : 0.35} />)}</svg>;
  if (kind === "line") return <svg viewBox="0 0 60 24" className="h-5 w-14"><path d="M2 20 L14 14 L26 16 L38 8 L58 4" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" /><circle cx="58" cy="4" r="3" fill="var(--lime)" /></svg>;
  if (kind === "pct") return <span className="figures text-sm font-extrabold">{value ?? "8.3%"}<span className="ml-1 text-[10px] font-semibold opacity-60">▲</span></span>;
  if (kind === "deal") return <svg viewBox="0 0 60 24" className="h-5 w-14"><circle cx="10" cy="12" r="7" fill={c} opacity="0.35" /><path d="M20 12 L40 12 M34 6 L40 12 L34 18" fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="50" cy="12" r="7" fill="var(--lime)" /></svg>;
  if (kind === "pin") return <svg viewBox="0 0 60 24" className="h-5 w-14">{[[8, 14], [22, 8], [34, 16], [48, 6]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.5" fill={x === 48 ? "var(--lime)" : c} opacity={x === 48 ? 1 : 0.4} />)}</svg>;
  return <svg viewBox="0 0 24 24" className="h-5 w-5"><circle cx="12" cy="12" r="9" fill="none" stroke={c} strokeWidth="2.5" /><path d="M12 7 L12 12 L16 14" stroke={c} strokeWidth="2.5" strokeLinecap="round" /></svg>;
}

export function ReportScene({ scene, className = "" }: { scene: string; className?: string }) {
  const cards = SCENES[scene] ?? SCENES[`${scene.split(":")[0]}:full`] ?? SCENES["wind:full"];
  return (
    <div className={`relative aspect-square w-full ${className}`} aria-hidden>
      <div className="absolute inset-[12%] rounded-full bg-white/10" />
      <div className="absolute left-[22%] top-[18%] h-[38%] w-[38%] rounded-full bg-lime/25 blur-2xl" />
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full text-white/25">
        <path d="M20 30 C 40 10, 60 50, 82 28" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 2.5" className="w-flow" />
        <path d="M22 74 C 44 92, 60 60, 80 78" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 2.5" className="w-flow" />
      </svg>
      {cards.map((c, i) =>
        c.label ? (
          <div key={i} className={`absolute w-[40%] rounded-[18px] p-3 shadow-[0_14px_30px_-12px_rgba(0,0,0,0.45)] ${c.accent ? "bg-lime text-brand-deep" : "bg-white text-ink"}`} style={{ left: `${c.x}%`, top: `${c.y}%`, transform: `rotate(${c.r}deg)` }}>
            <div className="flex items-center gap-2">
              <TileIcon name={c.icon} className="h-10 w-10 shrink-0" />
              <span className="text-[13px] font-extrabold leading-tight">{c.label}</span>
            </div>
            {c.mini && <div className="mt-2 flex items-center">{<Mini kind={c.mini} value={c.value} />}</div>}
          </div>
        ) : (
          <div key={i} className="absolute text-white" style={{ left: `${c.x}%`, top: `${c.y}%` }}>
            <TileIcon name={c.icon} className="h-24 w-24 drop-shadow-[0_10px_18px_rgba(0,0,0,0.35)]" />
          </div>
        ),
      )}
    </div>
  );
}
