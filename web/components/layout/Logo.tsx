// Wattlas mark: a rounded tile with a rising "W" that doubles as a power curve,
// ending in a lime sun dot. Works on the dark brand bar and on white.
export function LogoMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className}>
      <defs>
        <linearGradient id="wattlas-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#16b981" />
          <stop offset="1" stopColor="#0e9f6e" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#wattlas-tile)" />
      <path d="M6.5 11 L10.5 23 L15 14.5 L19.5 23 L24 9" fill="none" stroke="#072826" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="8" r="3" fill="#a3e635" stroke="#072826" strokeWidth="1.5" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark />
      <span className="text-[1.2rem] font-extrabold tracking-[-0.03em]">Wattlas</span>
    </span>
  );
}
