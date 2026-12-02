import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/fr", "/fr/solar", "/fr/wind", "/fr/tenders", "/fr/players", "/fr/economics", "/fr/pipeline", "/fr/grid", "/monitor", "/solar", "/wind", "/outlook", "/repowering", "/datacentres", "/profitability", "/transactions", "/costs/wind", "/costs/solar", "/hubs", "/grid", "/players", "/explore", "/open-data", "/connect", "/about", "/built", "/methodology", "/sources", "/downloads", "/reports", "/reports/live/wind/full", "/reports/live/solar/full", "/reports/live/grid/full", "/reports/live/transactions/full", "/reports/live/france/full", "/reports/live/france-wind/full", "/reports/live/france-solar/full", "/reports/wind-auction"].map((path) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: "daily",
  }));
}
