import type { Metadata } from "next";
import Link from "next/link";

import { IconBlob } from "@/components/home/Illustrations";
import { SourceFlow } from "@/components/home/SourceFlow";
import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { SOURCE_GROUPS } from "@/lib/sources";

export const metadata: Metadata = {
  title: "Data sources · Wattlas",
  description:
    "Every source behind Wattlas: what it contains, a link to the original, its licence and update rhythm, and how it feeds into the maps, charts and tables.",
};

export default async function SourcesPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-6xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Open data · Transparency</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Where the data comes from</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-muted">
            Wattlas only uses official registers and open data. Each source below links to the original, says what it contains, under which licence, and exactly where it shows up on this site.
          </p>
        </section>

        <SourceFlow />

        <nav aria-label="Source groups" className="scroll-row mt-10 flex gap-2 overflow-x-auto">
          {SOURCE_GROUPS.map((g) => (
            <a key={g.id} href={`#group-${g.id}`} className="shrink-0 rounded-full border border-rule bg-surface px-3.5 py-1.5 text-sm font-semibold hover:border-accent">
              {g.title}
            </a>
          ))}
        </nav>

        {SOURCE_GROUPS.map((g) => (
          <section key={g.id} id={`group-${g.id}`} className="tinted scroll-mt-28 my-8 rounded-[28px] px-4 py-8 sm:px-10 sm:py-10" style={{ ["--tint" as string]: g.tint }}>
            <div className="flex items-center gap-3">
              <IconBlob name={g.icon} size="md" />
              <div>
                <h2 className="text-3xl leading-[1.05] sm:text-4xl">{g.title}</h2>
                <p className="mt-1 text-ink-muted">{g.blurb}</p>
              </div>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {g.sources.map((s) => {
                const external = s.url.startsWith("http");
                return (
                  <article key={s.id} id={s.id} className="flex scroll-mt-28 flex-col rounded-[20px] bg-paper p-5 shadow-[0_1px_0_var(--rule)]">
                    <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">{s.publisher}</p>
                    <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em]">{s.name}</h3>
                    <p className="mt-3 text-sm leading-relaxed"><span className="font-semibold">What it is. </span>{s.what}</p>
                    <p className="mt-2 text-sm leading-relaxed"><span className="font-semibold">How Wattlas uses it. </span>{s.how}</p>
                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-ink-muted">
                      <dt className="font-semibold">Updates</dt><dd>{s.cadence}</dd>
                      <dt className="font-semibold">Licence</dt><dd>{s.licence}</dd>
                    </dl>
                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-ink-muted">Feeds into</span>
                      {s.pages.map((p) => (
                        <Link key={p.href + p.label} href={p.href} className="rounded-full border border-rule px-2.5 py-0.5 text-xs font-semibold hover:border-accent">{p.label}</Link>
                      ))}
                    </div>
                    <div className="mt-auto pt-4">
                      <a href={s.url} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="inline-flex items-center gap-1 rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper">
                        {external ? "Open the source" : "See the method"} <span aria-hidden>{external ? "↗" : "→"}</span>
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}

        <p className="pb-12 text-sm text-ink-muted">
          Processing, checks and known gaps are described on the <Link href="/methodology" className="underline underline-offset-2">methodology page</Link>; the files themselves are on <Link href="/open-data" className="underline underline-offset-2">open data</Link>. MaStR data © Bundesnetzagentur, DL-DE-BY-2.0, processed by Wattlas.
        </p>
      </main>
    </>
  );
}
