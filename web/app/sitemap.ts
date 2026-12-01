import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/monitor", "/solar", "/wind", "/outlook", "/repowering", "/datacentres", "/profitability", "/transactions", "/costs/wind", "/costs/solar", "/hubs", "/grid", "/players", "/explore", "/open-data", "/connect", "/about", "/built", "/methodology", "/sources", "/downloads", "/reports", "/reports/live/full", "/reports/live/market", "/reports/live/economics", "/reports/live/players", "/reports/live/execution", "/reports/wind-auction"].map((path) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: "daily",
  }));
}
