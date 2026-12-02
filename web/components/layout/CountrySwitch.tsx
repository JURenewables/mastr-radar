import Link from "next/link";

// Country switch (France kick-off, 2 Dec 2026). A native <details> dropdown:
// works without JavaScript, on phones and with the keyboard.
export const COUNTRIES = [
  { id: "de", href: "/", flag: "🇩🇪", name: "Germany", status: "Daily register, auctions, reports" },
  { id: "fr", href: "/fr", flag: "🇫🇷", name: "France", status: "New: register, map, report" },
] as const;

export type CountryId = (typeof COUNTRIES)[number]["id"];

export function CountrySwitch({ current }: { current: CountryId }) {
  const cur = COUNTRIES.find((c) => c.id === current) ?? COUNTRIES[0];
  return (
    <details className="group relative inline-block">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold text-brand-ink hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-lime [&::-webkit-details-marker]:hidden">
        <span aria-hidden>{cur.flag}</span>
        <span>{cur.name}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden className="opacity-70 transition-transform group-open:rotate-180">
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <span className="sr-only">Change country</span>
      </summary>
      <ul className="absolute left-0 top-full z-50 mt-2 w-60 rounded-[18px] border border-rule bg-paper p-1.5 text-ink shadow-[0_12px_40px_-12px_rgba(7,40,38,0.35)]">
        {COUNTRIES.map((c) => (
          <li key={c.id}>
            <Link href={c.href} aria-current={c.id === current ? "page" : undefined} className={`flex items-center gap-2.5 rounded-xl px-3 py-2 hover:bg-surface ${c.id === current ? "bg-surface" : ""}`}>
              <span aria-hidden className="text-lg">{c.flag}</span>
              <span className="flex-1">
                <span className="block text-sm font-bold">{c.name}</span>
                <span className="block text-xs text-ink-muted">{c.status}</span>
              </span>
              {c.id === current && <span className="text-xs font-semibold text-accent">✓</span>}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
