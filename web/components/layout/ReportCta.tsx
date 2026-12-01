"use client";

// A small "see the report" link at the top of pages that a themed report covers.
import Link from "next/link";
import { usePathname } from "next/navigation";

import { PAGE_REPORT, reportName, series } from "@/lib/reportThemes";

export function ReportCta() {
  const path = usePathname();
  const ref = PAGE_REPORT[path ?? ""];
  const s = ref ? series(ref.series) : undefined;
  const t = s?.themes.find((x) => x.id === ref?.theme);
  if (!s || !t) return null;
  return (
    <div className="no-print mx-auto mt-3 flex w-full max-w-5xl justify-end px-5">
      <Link href={`/reports/live/${s.id}/${t.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper px-3 py-1 text-[13px] font-semibold hover:border-accent">
        <span aria-hidden className="text-accent">▤</span> See more in the report: {reportName(s, t)} →
      </Link>
    </div>
  );
}
