"use client";

// Wind | solar switch for the detailed profitability sections; the choice is
// kept in the URL hash (#solar) so a view can be shared.
import { useEffect, useState } from "react";

import { Profit } from "@/components/costs/Profit";

const TABS = [
  { id: "wind" as const, label: "Onshore wind" },
  { id: "solar" as const, label: "Solar PV" },
];

export function ProfitabilityTabs({ version }: { version: string }) {
  const [tech, setTech] = useState<"wind" | "solar">("wind");
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (window.location.hash === "#solar") setTech("solar");
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const pick = (t: "wind" | "solar") => {
    setTech(t);
    try {
      history.replaceState(null, "", t === "solar" ? "#solar" : "#wind");
    } catch {}
  };
  return (
    <div>
      <div role="tablist" aria-label="Technology" className="sticky top-16 z-10 mb-2 inline-flex rounded-full border border-rule bg-paper p-1 text-sm shadow-sm">
        {TABS.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tech === t.id} onClick={() => pick(t.id)} className={`rounded-full px-4 py-1.5 font-semibold ${tech === t.id ? "bg-ink text-paper" : "text-ink-muted"}`}>
            {t.label}
          </button>
        ))}
      </div>
      <Profit key={tech} tech={tech} version={version} />
    </div>
  );
}
