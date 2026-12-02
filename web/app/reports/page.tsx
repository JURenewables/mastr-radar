import type { Metadata } from "next";
import Link from "next/link";

import { IconBlob } from "@/components/home/Illustrations";
import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { COUNTRY_LABEL, type CountryId, SERIES, editions } from "@/lib/reports";

export const metadata: Metadata = {
  title: "Reports · Wattlas",
  description: "Reports for Germany (onshore wind and solar auctions, grid and data centres, transactions) and France (market report, wind and solar tenders). Print or save as PDF.",
};

export default async function ReportsPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const eds = editions().slice().sort((a, b) => Number(b.frozen) - Number(a.frozen));
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Reports</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Market intelligence, by country</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-muted">
            Pick a country. Each finding comes with a &quot;So what&quot; for developers, IPPs and investors. German reports come in quarterly editions: a quarter&apos;s edition is frozen with its data so it stays citable, and the next one is built on the daily data.
          </p>
          <nav aria-label="Countries" className="mt-6 grid gap-3 sm:grid-cols-2">
            {(["de", "fr"] as CountryId[]).map((c) => (
              <a key={c} href={`#${c}`} className="flex items-center gap-3 rounded-[20px] border border-rule bg-surface p-4 hover:border-accent">
                <span aria-hidden className="text-3xl">{COUNTRY_LABEL[c].flag}</span>
                <span>
                  <span className="block text-xl font-extrabold">{COUNTRY_LABEL[c].name}</span>
                  <span className="block text-sm text-ink-muted">{SERIES.filter((x) => x.country === c).map((x) => x.title).join(" · ")}</span>
                </span>
              </a>
            ))}
          </nav>
        </section>
        {(["de", "fr"] as CountryId[]).map((c) => {
          const series = SERIES.filter((x) => x.country === c);
          // French reports run on the live data only (no frozen French edition yet)
          const cEds = c === "fr" ? eds.filter((e) => !e.frozen) : eds;
          return (
            <section key={c} id={c} className="scroll-mt-24 pb-6">
              <h2 className="mb-5 flex items-center gap-3 border-t border-ink pt-6 text-3xl sm:text-4xl"><span aria-hidden>{COUNTRY_LABEL[c].flag}</span>{COUNTRY_LABEL[c].name}</h2>
              {cEds.map((e) => (
                <section key={e.id} className="tinted mb-8 rounded-[28px] px-4 py-8 sm:px-10 sm:py-10" style={{ ["--tint" as string]: e.frozen ? "var(--tech-wind-onshore)" : "var(--accent)" }}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-2xl font-extrabold">{c === "fr" ? "Live edition" : e.label}</h3>
                    <span className="rounded-full bg-paper px-3 py-1 text-xs font-semibold text-ink-muted">{e.frozen ? `Frozen${e.asOf ? `, data as of ${formatDate(e.asOf)}` : ""}` : "Updated with each data run"}</span>
                  </div>
                  {c === "de" && <p className="mt-2 max-w-2xl text-sm text-ink-muted">{e.note}</p>}
                  <div className="mt-6 grid gap-4">
                    {series.map((x) => (
                      <div key={x.id} className="rounded-[22px] bg-paper p-4 sm:p-5">
                        <Link href={`/reports/${e.id}/${x.id}/full`} className="group flex gap-4">
                          <IconBlob name={x.icon} size="lg" />
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-accent">{x.themes.length > 1 ? `Full report + ${x.themes.length - 1} topic reports` : "Report"}</span>
                            <span className="block text-xl font-extrabold tracking-[-0.02em] group-hover:underline">{x.themes[0].title}</span>
                            <span className="mt-1 block text-sm text-ink-muted">{x.themes[0].text}</span>
                          </span>
                        </Link>
                        {x.themes.length > 1 && (
                          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                            {x.themes.slice(1).map((t) => (
                              <li key={t.id}>
                                <Link href={`/reports/${e.id}/${x.id}/${t.id}`} className="flex h-full gap-3 rounded-[16px] border border-rule p-3 hover:border-accent">
                                  <IconBlob name={t.icon} size="sm" />
                                  <span className="min-w-0">
                                    <span className="block font-extrabold leading-tight">{t.title}</span>
                                    <span className="mt-0.5 block text-[13px] text-ink-muted">{t.text}</span>
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </section>
          );
        })}
      </main>
    </>
  );
}
