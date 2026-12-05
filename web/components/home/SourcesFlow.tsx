// "16 public sources, one atlas": the sources graphic from the intro video,
// at the bottom of the landing page. Desktop: animated SVG (data flows into
// Wattlas, out come maps, charts, open data and AI answers). Phone: stacked.
import Link from "next/link";

const SRC: [string, string][] = [
  ["Marktstammdatenregister", "every power plant"], ["BNetzA auctions", "awards and prices"], ["SMARD", "power and prices"], ["Deutscher Wetterdienst", "wind and sun"],
  ["ENTSO-E", "cross-border flows"], ["Netztransparenz", "redispatch"], ["OpenStreetMap", "power grid"], ["SciGRID_gas", "gas pipelines"],
  ["Hydrogen core network", "BNetzA"], ["BKG", "regions, population"], ["AG Energiebilanzen", "demand by sector"], ["KBA", "electric cars"],
  ["Grid development plan", "scenarios"], ["IEA", "outlook"], ["Bitkom", "data centres"], ["Cost studies", "WindGuard, ISE, DEA, IRENA"],
];
const OUT: [string, string][] = [
  ["Maps", "M-18,-14 l12,-6 l12,6 l12,-6 v28 l-12,6 l-12,-6 l-12,6z"],
  ["Charts", "M-20,16 v-12 M-6,16 v-24 M8,16 v-16 M22,16 v-30"],
  ["Open data", "M-14,-18 h20 l10,10 v28 h-30z"],
  ["AI answers", "M-22,-14 h44 v24 h-24 l-12,10 v-10 h-8z"],
];
const CX = 1000, CY = 270;
const badge = (i: number) => ({ x: 190 + (i % 2) * 360, y: 40 + Math.floor(i / 2) * 66 });
const outY = (i: number) => 90 + i * 120;

function Mark({ size = 160 }: { size?: number }) {
  const s = size / 160;
  return (
    <g transform={`scale(${s})`}>
      <rect x={-80} y={-80} width={160} height={160} rx={44} fill="url(#sf-tile)" />
      <path d="M-48,-25 L-28,35 L-5,-7 L18,35 L40,-35" fill="none" stroke="#072826" strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={45} cy={-40} r={15} fill="#a3e635" stroke="#072826" strokeWidth={7} />
    </g>
  );
}

export function SourcesFlow() {
  return (
    <div className="brand-hero overflow-hidden rounded-[20px] p-5 text-white sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime">Where the data comes from</p>
      <h2 className="mt-2 text-3xl text-white sm:text-4xl">16 public sources, one atlas</h2>
      <p className="mt-2 max-w-2xl text-sm text-brand-muted">Official registers, auctions, weather, grid, market and cost data. Normally in different places and formats; here connected and updated every day.</p>

      {/* Desktop: animated */}
      <svg viewBox="0 0 1600 560" className="mt-6 hidden w-full md:block" role="img" aria-label="Sixteen public data sources flow into Wattlas, which turns them into maps, charts, open data and AI answers, updated daily.">
        <defs>
          <linearGradient id="sf-tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#16b981" /><stop offset="1" stopColor="#0e9f6e" /></linearGradient>
        </defs>
        {SRC.map(([n, sub], i) => {
          const { x, y } = badge(i);
          return (
            <g key={n} transform={`translate(${x},${y})`}>
              <rect x={-165} y={-27} width={330} height={54} rx={27} fill="#fff" />
              <text y={-3} textAnchor="middle" fontSize={19} fontWeight={800} fill="#0b3d3a">{n}</text>
              <text y={18} textAnchor="middle" fontSize={15} fontWeight={700} fill="#56645f">{sub}</text>
            </g>
          );
        })}
        {SRC.map((_, i) => {
          const { x, y } = badge(i);
          const d = `M${x + 170},${y} Q${(x + 170 + CX) / 2},${(y + CY) / 2 - 40} ${CX},${CY}`;
          return (
            <circle key={i} r={6} fill={i % 3 ? "#a3e635" : "#7cc8ff"} className="sf-particle" opacity={0}>
              <animateMotion dur="2.4s" repeatCount="indefinite" begin={`${(i * 0.37) % 2.4}s`} path={d} />
              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.8;1" dur="2.4s" repeatCount="indefinite" begin={`${(i * 0.37) % 2.4}s`} />
            </circle>
          );
        })}
        {OUT.map(([n], i) => (
          <path key={n} d={`M${CX + 110},${CY} C${CX + 200},${CY} ${1210},${outY(i)} ${1290},${outY(i)}`} fill="none" stroke="#a3e635" strokeWidth={4} strokeLinecap="round" className="sf-beam" />
        ))}
        <g transform={`translate(${CX},${CY})`}>
          <circle r={100} fill="#0e9f6e" opacity={0.25} />
          <circle r={100} fill="none" stroke="#a3e635" strokeWidth={5} className="sf-pulse" />
          <circle r={100} fill="none" stroke="#a3e635" strokeWidth={5} className="sf-pulse" style={{ animationDelay: "1.2s" }} />
          <Mark size={130} />
        </g>
        <g transform={`translate(${CX},${CY + 160})`}>
          <rect x={-130} y={-26} width={260} height={52} rx={26} fill="rgba(255,255,255,.12)" stroke="#a3e635" strokeWidth={3} />
          <circle cx={-95} r={13} fill="none" stroke="#a3e635" strokeWidth={3.5} />
          <line x1={-95} y1={0} x2={-95} y2={-9} stroke="#a3e635" strokeWidth={3.5} strokeLinecap="round" className="sf-hand" />
          <text x={-68} y={9} fontSize={26} fontWeight={800} fill="#fff">updated daily</text>
        </g>
        {OUT.map(([n, d], i) => (
          <g key={n} transform={`translate(1330,${outY(i)})`}>
            <rect x={-40} y={-44} width={270} height={88} rx={44} fill="rgba(255,255,255,.1)" stroke="#a3e635" strokeWidth={3} />
            <circle cx={6} r={30} fill="#a3e635" />
            <path d={d} transform="translate(6,0) scale(0.9)" fill="none" stroke="#072826" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
            <text x={52} y={10} fontSize={30} fontWeight={800} fill="#fff">{n}</text>
          </g>
        ))}
      </svg>

      {/* Phone: stacked */}
      <div className="mt-5 md:hidden">
        <ul className="grid grid-cols-2 gap-1.5">
          {SRC.map(([n, sub]) => (
            <li key={n} className="rounded-2xl bg-white px-2 py-1.5 text-center leading-tight">
              <span className="block break-words text-[10.5px] font-extrabold text-brand">{n.replace("Marktstammdaten", "Marktstammdaten\u00AD")}</span>
              <span className="block truncate text-[10px] font-semibold text-[#56645f]">{sub}</span>
            </li>
          ))}
        </ul>
        <div className="my-4 flex items-center justify-center gap-3">
          <svg width="56" height="56" viewBox="-90 -90 180 180" aria-hidden><defs><linearGradient id="sf-tile-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#16b981" /><stop offset="1" stopColor="#0e9f6e" /></linearGradient></defs>
            <rect x={-80} y={-80} width={160} height={160} rx={44} fill="url(#sf-tile-m)" /><path d="M-48,-25 L-28,35 L-5,-7 L18,35 L40,-35" fill="none" stroke="#072826" strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" /><circle cx={45} cy={-40} r={15} fill="#a3e635" stroke="#072826" strokeWidth={7} /></svg>
          <span className="rounded-full border-2 border-lime px-3 py-1 text-sm font-extrabold">updated daily</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {OUT.map(([n]) => <span key={n} className="rounded-full border border-lime/70 bg-white/10 px-3 py-1.5 text-center text-sm font-extrabold">{n}</span>)}
        </div>
      </div>

      <Link href="/sources" className="mt-5 inline-block rounded-full bg-lime px-4 py-2 text-sm font-bold text-brand-deep hover:brightness-110">Every source, with licence →</Link>
    </div>
  );
}
