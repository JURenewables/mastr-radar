import Link from "next/link";

import { EUROPE_COUNTRIES, EUROPE_LABELS, EUROPE_VIEWBOX } from "@/lib/europeMap";

// Landing-page country picker: Europe with the covered countries lit and
// clickable. Server-rendered SVG with real links, so it works without
// JavaScript and with the keyboard; the buttons below repeat the choice.
const LIVE: Record<string, { href: string; name: string; flag: string; note: string }> = {
  "276": { href: "/monitor", name: "Germany", flag: "🇩🇪", note: "Daily register · auctions · reports" },
  "250": { href: "/fr", name: "France", flag: "🇫🇷", note: "New · register, map and report" },
};

export function EuropePicker({ className = "" }: { className?: string }) {
  return (
    <figure className={className}>
      <svg viewBox={EUROPE_VIEWBOX} role="img" aria-labelledby="eu-title" className="h-auto w-full">
        <title id="eu-title">Map of Europe. Germany and France are highlighted; choose one to open its dashboards.</title>
        {EUROPE_COUNTRIES.filter((c) => !LIVE[c.id]).map((c) => (
          <path key={c.id + c.name} d={c.d} fill="rgba(255,255,255,0.09)" stroke="rgba(255,255,255,0.22)" strokeWidth={0.6} />
        ))}
        {EUROPE_COUNTRIES.filter((c) => LIVE[c.id]).map((c) => {
          const x = LIVE[c.id];
          const [lx, ly] = EUROPE_LABELS[c.id];
          return (
            <a key={c.id} href={x.href} aria-label={`Open ${x.name}`} className="group outline-none">
              <path d={c.d} className="fill-lime/80 stroke-white transition-colors group-hover:fill-lime group-focus-visible:fill-lime" strokeWidth={1.2} />
              <g className="pointer-events-none">
                <rect x={lx - 46} y={ly - 15} width={92} height={30} rx={15} fill="#0B3D3A" opacity={0.92} />
                <text x={lx} y={ly + 5} textAnchor="middle" fontSize={15} fontWeight={800} fill="#fff">{x.name}</text>
              </g>
            </a>
          );
        })}
      </svg>
      <figcaption className="mt-3 grid grid-cols-2 gap-2">
        {Object.values(LIVE).map((x) => (
          <Link key={x.href} href={x.href} className="rounded-[16px] bg-white/10 px-3 py-2 hover:bg-white/15">
            <span className="block text-sm font-bold"><span aria-hidden>{x.flag}</span> {x.name} →</span>
            <span className="block text-xs text-brand-muted">{x.note}</span>
          </Link>
        ))}
      </figcaption>
    </figure>
  );
}
