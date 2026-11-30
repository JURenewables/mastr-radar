// Cartoon illustrations for the landing page. Pure SVG + CSS animation (off with reduced motion).
import { GERMANY_PATHS, SOLAR_DOTS, WIND_DOTS } from "@/lib/germanyPaths";

function Turbine({ x, y, h, delay = 0, speed = 5 }: { x: number; y: number; h: number; delay?: number; speed?: number }) {
  const hy = y - h;
  const blade = `M0 0 C ${h * 0.07} ${-h * 0.2}, ${h * 0.035} ${-h * 0.46}, 0 ${-h * 0.52} C ${-h * 0.035} ${-h * 0.42}, ${-h * 0.045} ${-h * 0.2}, 0 0 Z`;
  return (
    <g>
      <path d={`M${x - h * 0.035} ${y} L${x - h * 0.013} ${hy} L${x + h * 0.013} ${hy} L${x + h * 0.035} ${y} Z`} fill="#fff" />
      <g className="w-spin" style={{ transformOrigin: `${x}px ${hy}px`, animationDuration: `${speed}s`, animationDelay: `${-delay}s` }}>
        {[0, 120, 240].map((r) => (
          <path key={r} d={blade} fill="#fff" transform={`translate(${x} ${hy}) rotate(${r})`} />
        ))}
      </g>
      <circle cx={x} cy={hy} r={Math.max(3, h * 0.045)} fill="#fff" />
    </g>
  );
}

function Panel({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 L60 0 L72 32 L12 32 Z" fill="#1e3a8a" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 0 L32 32 M40 0 L52 32 M6 16 L66 16" stroke="#93c5fd" strokeWidth="1.5" />
      <path d="M36 32 L36 44 M26 44 L46 44" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

export function HeroScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 760 760" className={className} role="img" aria-label="Cartoon map of Germany with wind turbines, solar panels, a battery and power lines">
      {/* sun */}
      <g className="w-spin" style={{ transformOrigin: "668px 92px", animationDuration: "40s" }}>
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M668 30 L668 46" stroke="var(--tech-solar)" strokeWidth="6" strokeLinecap="round" transform={`rotate(${i * 30} 668 92)`} />
        ))}
      </g>
      <circle cx="668" cy="92" r="34" fill="var(--tech-solar)" />
      <g transform="translate(70 0)">
        {GERMANY_PATHS.map((d, i) => (
          <path key={i} d={d} fill="rgba(255,255,255,.07)" stroke="rgba(169,199,193,.45)" strokeWidth="1.5" />
        ))}
        {WIND_DOTS.map(([x, y], i) => (
          <circle key={`w${i}`} cx={x} cy={y} r="5" fill="var(--lime)" className="w-blink" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />
        ))}
        {SOLAR_DOTS.map(([x, y], i) => (
          <rect key={`s${i}`} x={x - 4} y={y - 4} width="8" height="8" rx="2" fill="var(--tech-solar)" className="w-blink" style={{ animationDelay: `${(i % 5) * 0.55}s` }} />
        ))}
        {/* power line north → south */}
        <path d="M250 175 C 300 300, 230 380, 330 470 S 360 600, 380 640" fill="none" stroke="rgba(163,230,53,.25)" strokeWidth="6" strokeLinecap="round" />
        <path d="M250 175 C 300 300, 230 380, 330 470 S 360 600, 380 640" fill="none" stroke="var(--lime)" strokeWidth="6" strokeLinecap="round" className="w-flow" />
        <Turbine x={205} y={205} h={120} speed={4.5} />
        <Turbine x={285} y={160} h={95} speed={5.5} delay={1} />
        <Turbine x={130} y={250} h={80} speed={4} delay={2} />
        <Turbine x={430} y={215} h={70} speed={6} delay={0.5} />
        {/* battery */}
        <g transform="translate(395 420)">
          <rect x="0" y="0" width="54" height="84" rx="12" fill="var(--tech-storage)" stroke="#fff" strokeWidth="3" />
          <rect x="18" y="-9" width="18" height="10" rx="3" fill="#fff" />
          <rect x="11" y="12" width="32" height="60" rx="6" fill="var(--lime)" className="w-charge" />
        </g>
        <Panel x={300} y={600} s={1.1} />
        <Panel x={385} y={630} s={0.95} />
        <Panel x={225} y={640} s={0.85} />
      </g>
    </svg>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  map: (<><path d="M10 14 L24 9 L40 14 L54 9 L54 50 L40 55 L24 50 L10 55 Z" fill="#fff" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /><path d="M24 9 L24 50 M40 14 L40 55" stroke="currentColor" strokeWidth="3" /><circle cx="33" cy="30" r="5" fill="var(--lime)" stroke="currentColor" strokeWidth="2.5" /></>),
  wind: (<><path d="M30 58 L31 26 L33 26 L34 58 Z" fill="currentColor" /><g className="w-spin" style={{ transformOrigin: "32px 24px", animationDuration: "5s" }}>{[0, 120, 240].map((r) => <path key={r} d="M0 0 C 3 -7, 2 -16, 0 -19 C -2 -15, -2 -7, 0 0 Z" fill="currentColor" transform={`translate(32 24) rotate(${r})`} />)}</g><circle cx="32" cy="24" r="3" fill="currentColor" /></>),
  solar: (<><circle cx="48" cy="14" r="7" fill="var(--tech-solar)" /><path d="M8 30 L44 30 L52 48 L16 48 Z" fill="#1e3a8a" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /><path d="M20 30 L28 48 M32 30 L40 48 M12 39 L48 39" stroke="#93c5fd" strokeWidth="2" /><path d="M34 48 L34 56 M26 56 L42 56" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></>),
  outlook: (<><path d="M8 54 L56 54" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><path d="M12 46 L24 38 L34 42 L50 20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><path d="M42 18 L52 17 L51 27" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="50" cy="20" r="4" fill="var(--lime)" /></>),
  repower: (<><path d="M30 56 L31 28 L33 28 L34 56 Z" fill="currentColor" />{[0, 120, 240].map((r) => <path key={r} d="M0 0 C 2 -5, 1 -11, 0 -13 C -1 -10, -1 -5, 0 0 Z" fill="currentColor" transform={`translate(32 26) rotate(${r})`} />)}<path d="M10 30 A22 22 0 0 1 32 8" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" /><path d="M54 30 A22 22 0 0 1 44 48" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" /><path d="M27 4 L33 8 L28 13" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></>),
  costs: (<><ellipse cx="26" cy="46" rx="16" ry="6" fill="var(--tech-solar)" stroke="currentColor" strokeWidth="3" /><path d="M10 38 L10 46 M42 38 L42 46" stroke="currentColor" strokeWidth="3" /><ellipse cx="26" cy="38" rx="16" ry="6" fill="var(--tech-solar)" stroke="currentColor" strokeWidth="3" /><ellipse cx="26" cy="30" rx="16" ry="6" fill="var(--tech-solar)" stroke="currentColor" strokeWidth="3" /><path d="M44 26 L54 14 M54 14 L46 14 M54 14 L54 22" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></>),
  players: (<><rect x="8" y="34" width="16" height="20" rx="3" fill="#fff" stroke="currentColor" strokeWidth="3" /><rect x="24" y="22" width="16" height="32" rx="3" fill="var(--lime)" stroke="currentColor" strokeWidth="3" /><rect x="40" y="40" width="16" height="14" rx="3" fill="#fff" stroke="currentColor" strokeWidth="3" /><path d="M32 8 L35 14 L41 14 L36 18 L38 24 L32 20 L26 24 L28 18 L23 14 L29 14 Z" fill="var(--tech-solar)" /></>),
  grid: (<><path d="M32 6 L20 58 M32 6 L44 58 M14 18 L50 18 M18 30 L46 30 M24 42 L40 42 M22 48 L42 36 M22 36 L42 48" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" /><path d="M4 14 Q 12 22 14 18 M60 14 Q 52 22 50 18" stroke="var(--lime)" strokeWidth="3" fill="none" className="w-flow" /></>),
  hubs: (<><path d="M32 32 L14 14 M32 32 L52 14 M32 32 L12 50 M32 32 L52 50" stroke="currentColor" strokeWidth="3" /><circle cx="32" cy="32" r="9" fill="var(--lime)" stroke="currentColor" strokeWidth="3" /><circle cx="14" cy="14" r="6" fill="var(--tech-solar)" stroke="currentColor" strokeWidth="2.5" /><circle cx="52" cy="14" r="6" fill="var(--tech-wind-onshore)" stroke="currentColor" strokeWidth="2.5" /><circle cx="12" cy="50" r="6" fill="var(--tech-storage)" stroke="currentColor" strokeWidth="2.5" /><circle cx="52" cy="50" r="6" fill="#fff" stroke="currentColor" strokeWidth="2.5" /></>),
  dc: (<>{[10, 26, 42].map((y) => <g key={y}><rect x="12" y={y} width="40" height="13" rx="3" fill="#fff" stroke="currentColor" strokeWidth="3" /><circle cx="20" cy={y + 6.5} r="2.5" fill="var(--lime)" className="w-blink" /><path d={`M28 ${y + 6.5} L44 ${y + 6.5}`} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></g>)}</>),
  explore: (<><circle cx="27" cy="27" r="15" fill="#fff" stroke="currentColor" strokeWidth="4" /><path d="M38 38 L54 54" stroke="currentColor" strokeWidth="6" strokeLinecap="round" /><path d="M20 32 L20 26 M26 32 L26 21 M32 32 L32 24" stroke="var(--accent)" strokeWidth="3.5" strokeLinecap="round" /></>),
  ai: (<><rect x="10" y="18" width="30" height="26" rx="8" fill="#fff" stroke="currentColor" strokeWidth="3" /><circle cx="20" cy="30" r="3" fill="currentColor" /><circle cx="30" cy="30" r="3" fill="currentColor" /><path d="M25 18 L25 11" stroke="currentColor" strokeWidth="3" /><circle cx="25" cy="9" r="3" fill="var(--lime)" /><path d="M40 31 C 48 31, 46 44, 54 44" fill="none" stroke="currentColor" strokeWidth="3" /><rect x="50" y="38" width="10" height="12" rx="2" fill="var(--lime)" stroke="currentColor" strokeWidth="2.5" /></>),
  battery: (<><rect x="18" y="12" width="28" height="44" rx="7" fill="#fff" stroke="currentColor" strokeWidth="3" /><rect x="26" y="6" width="12" height="7" rx="2" fill="currentColor" /><rect x="23" y="20" width="18" height="31" rx="4" fill="var(--lime)" className="w-charge" /><path d="M34 24 L28 35 L34 35 L30 46" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /></>),
  h2: (<><circle cx="24" cy="36" r="16" fill="#e0f2fe" stroke="currentColor" strokeWidth="3" /><text x="24" y="42" textAnchor="middle" fontSize="15" fontWeight="800" fill="currentColor">H₂</text><circle cx="46" cy="18" r="8" fill="#fff" stroke="currentColor" strokeWidth="3" className="w-blink" /><circle cx="50" cy="40" r="5" fill="#fff" stroke="currentColor" strokeWidth="2.5" /></>),
  tag: (<><path d="M8 30 L30 8 L54 8 L54 32 L32 54 Z" fill="var(--lime)" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /><circle cx="44" cy="18" r="4" fill="#fff" stroke="currentColor" strokeWidth="2.5" /><text x="29" y="38" textAnchor="middle" fontSize="14" fontWeight="800" fill="currentColor" transform="rotate(-45 29 34)">ct</text></>),
  home: (<><path d="M8 30 L32 10 L56 30" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M14 26 L14 54 L50 54 L50 26" fill="#fff" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /><path d="M34 26 L27 39 L35 39 L29 50" fill="none" stroke="var(--tech-solar)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></>),
  chart: (<><path d="M8 54 L56 54" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />{[[12, 34], [24, 24], [36, 40], [48, 14]].map(([x, y]) => <rect key={x} x={x} y={y} width="9" height={54 - y} rx="2.5" fill={x === 48 ? "var(--lime)" : "#fff"} stroke="currentColor" strokeWidth="2.5" />)}</>),
  book: (<><path d="M8 14 Q 20 8 32 14 Q 44 8 56 14 L56 52 Q 44 46 32 52 Q 20 46 8 52 Z" fill="#fff" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /><path d="M32 14 L32 52" stroke="currentColor" strokeWidth="3" /><path d="M14 24 L26 22 M14 32 L26 30 M38 22 L50 24 M38 30 L50 32" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" /></>),
  person: (<><circle cx="32" cy="22" r="11" fill="#fde7c8" stroke="currentColor" strokeWidth="3" /><path d="M12 56 C 12 40, 52 40, 52 56" fill="var(--accent)" stroke="currentColor" strokeWidth="3" /><path d="M22 18 Q 32 6 42 18" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></>),
  download: (<><rect x="10" y="40" width="44" height="14" rx="4" fill="#fff" stroke="currentColor" strokeWidth="3" /><path d="M32 8 L32 38 M20 26 L32 38 L44 26" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="46" cy="47" r="3" fill="var(--lime)" /></>),
};

export function TileIcon({ name, className = "h-14 w-14" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={`${className} text-ink`} aria-hidden>
      {ICONS[name]}
    </svg>
  );
}

/** Pick a cartoon icon for a section from its eyebrow and id. */
const RULES: [RegExp, string][] = [
  [/batter|storage/i, "battery"],
  [/hydrogen|h2/i, "h2"],
  [/solar|rooftop|balcon|park, roof/i, "solar"],
  [/repower/i, "repower"],
  [/turbine|maker/i, "wind"],
  [/auction|award|winner|bid|merit|run-up|win/i, "tag"],
  [/cost|earn|return|price|business|worth|money|profit/i, "costs"],
  [/grid|redispatch|curtail|control area|cross-border|connect|plug|flow|day of/i, "grid"],
  [/hub/i, "hubs"],
  [/data cent|datacent|new loads|overheat/i, "dc"],
  [/demand|electrif|industry|heat/i, "home"],
  [/target|outlook|trend|since|growth|rise|wave|rules|pipeline|build-out/i, "outlook"],
  [/where|region|map|fit|place/i, "map"],
  [/player|developer|compan|champion|lean|portfolio|profile|who|leader|exit|permit|people|size vs|side by side/i, "players"],
  [/wind/i, "wind"],
];
export function iconFor(...keys: string[]): string {
  const k = keys.join(" ");
  for (const [re, icon] of RULES) if (re.test(k)) return icon;
  return "chart";
}

/** Soft tinted blob with a cartoon icon. */
export function IconBlob({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "h-20 w-20 rounded-[24px]" : size === "md" ? "h-14 w-14 rounded-[18px]" : "h-11 w-11 rounded-[14px]";
  const ic = size === "lg" ? "h-14 w-14" : size === "md" ? "h-10 w-10" : "h-8 w-8";
  return (
    <span className={`flex shrink-0 items-center justify-center ${box}`} style={{ background: `color-mix(in srgb, ${TINT[name] ?? "var(--accent)"} 22%, transparent)` }}>
      <TileIcon name={name} className={ic} />
    </span>
  );
}
export const TINT: Record<string, string> = {
  map: "var(--accent)", wind: "var(--tech-wind-onshore)", solar: "var(--tech-solar)", outlook: "var(--accent)", repower: "var(--tech-wind-onshore)",
  costs: "var(--tech-solar)", players: "var(--lime)", grid: "var(--tech-hydro)", hubs: "var(--tech-storage)", dc: "var(--tech-wind-offshore)",
  explore: "var(--accent)", ai: "var(--lime)", battery: "var(--tech-storage)", h2: "var(--tech-hydro)", tag: "var(--lime)", home: "var(--tech-solar)",
  chart: "var(--accent)", book: "var(--accent)", person: "var(--tech-solar)", download: "var(--accent)",
};

export const tintFor = (icon: string) => TINT[icon] ?? "var(--accent)";
