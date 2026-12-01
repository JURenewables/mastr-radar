import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SheetTable } from "@/components/downloads/SheetTable";
import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { SHEETS } from "@/lib/datasheets";
import { formatDate } from "@/lib/format";

export function generateStaticParams() {
  return SHEETS.map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const s = SHEETS.find((x) => x.id === id);
  return s ? { title: `${s.title} · Downloads · Wattlas`, description: s.text } : {};
}

export default async function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = SHEETS.find((x) => x.id === id);
  if (!s) notFound();
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-6xl px-5">
        <section className="py-8 sm:py-10">
          <Link href="/downloads" className="text-sm text-ink-muted hover:underline">← Downloads</Link>
          <h1 className="mt-3 max-w-4xl text-[2rem] leading-[1.08] sm:text-5xl">{s.title}</h1>
          <p className="mt-3 max-w-3xl text-ink-muted">{s.text} Filter with the search box or the ▾ next to each column, sort by clicking a column name, choose columns, then download the result as CSV.</p>
        </section>
        <div className="mb-12">{data.ok ? <SheetTable id={s.id} version={data.manifest.as_of} /> : <p className="text-ink-muted">{data.reason}</p>}</div>
      </main>
    </>
  );
}
