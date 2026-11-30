import type { Metadata } from "next";
import Link from "next/link";

import { Header } from "@/components/layout/Header";
import { VideoCard } from "@/components/ui/VideoCard";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "About · Wattlas",
  description: "Who built Wattlas and why: a renewables professional who turned Germany's official energy register into a free, AI-ready atlas of the energy transition.",
};

const WHY = [
  ["The data is public, but hard to use", "Germany registers every power plant, down to balcony solar, in the Marktstammdatenregister. The bulk export is several gigabytes of XML; most people never see past the search form."],
  ["The questions are always the same", "Who is building what, where, at what price, and is it enough? In the industry these answers usually sit in paid reports or in someone's spreadsheet."],
  ["AI changes who can build tools", "I wanted to find out how far one person with domain knowledge gets with an AI coding assistant, done properly: contracts, checks, tests and evals, not a demo."],
];

export default async function AboutPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-3xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">About</p>
          <h1 className="mt-4 text-[2.4rem] leading-[1.04] sm:text-6xl">Hi, I&rsquo;m Jonathan.</h1>
          <p className="mt-5 text-lg text-ink-muted">
            I work in Germany&rsquo;s renewable energy industry. Wattlas is my side project: an open,
            daily-updated atlas of the energy transition, built in about a month with Claude Code,
            mostly from my phone.
          </p>
          <div className="mt-8"><VideoCard id="intro" /></div>
        </section>

        <section className="border-t border-rule py-10">
          <h2 className="text-2xl sm:text-3xl">Why I built it</h2>
          <ul className="mt-6 space-y-4">
            {WHY.map(([t, d]) => (
              <li key={t} className="rounded-[20px] bg-surface p-5">
                <p className="font-bold">{t}</p>
                <p className="mt-1 text-sm text-ink-muted">{d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-t border-rule py-10">
          <h2 className="text-2xl sm:text-3xl">What I care about</h2>
          <ul className="mt-5 space-y-2 text-ink-muted">
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />Numbers you can trust: a source and an as-of date on every chart, and an honest word about gaps.</li>
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />Plain language: the energy transition matters to everyone, not only to people in the industry.</li>
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />AI that shows its work: the Ask box tells you which data it used, and its answers are tested.</li>
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />Privacy: no names or locations of private owners, ever.</li>
          </ul>
        </section>

        <section className="border-t border-rule py-10">
          <h2 className="text-2xl sm:text-3xl">More</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Link href="/built" className="group rounded-[20px] border border-rule p-5 hover:bg-surface">
              <p className="font-bold">How it&rsquo;s built <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span></p>
              <p className="mt-1 text-sm text-ink-muted">The process with Claude Code, my corrections, the checks and the evals.</p>
            </Link>
            <a href="https://github.com/JURenewables/mastr-radar" className="group rounded-[20px] border border-rule p-5 hover:bg-surface">
              <p className="font-bold">The code <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span></p>
              <p className="mt-1 text-sm text-ink-muted">Everything is open: pipeline, site, data contracts and plan.</p>
            </a>
          </div>
          <p className="mt-6 text-xs text-ink-muted">Wattlas is a personal project, independent of any employer. Views and any errors are my own.</p>
        </section>
      </main>
    </>
  );
}
