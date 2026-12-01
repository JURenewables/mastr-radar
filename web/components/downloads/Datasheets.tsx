// Datasheet list on /downloads: one row per sheet with a link to its table
// page, where it can be filtered and downloaded as CSV.
import Link from "next/link";

import { SHEETS } from "@/lib/datasheets";

export function Datasheets() {
  return (
    <ul className="divide-y divide-rule overflow-hidden rounded-[20px] border border-rule bg-paper">
      {SHEETS.map((s) => (
        <li key={s.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-extrabold tracking-[-0.01em]">{s.title}</p>
            <p className="mt-0.5 text-[13px] text-ink-muted">{s.text}</p>
          </div>
          <Link href={`/downloads/${s.id}`} className="shrink-0 self-start rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper sm:self-center">
            Download →
          </Link>
        </li>
      ))}
    </ul>
  );
}
