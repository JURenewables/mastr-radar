import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/monitor", "/solar", "/wind", "/outlook", "/repowering", "/datacentres", "/profitability", "/transactions", "/costs/wind", "/costs/solar", "/hubs", "/grid", "/players", "/explore", "/open-data", "/connect", "/about", "/built", "/methodology", "/sources", "/downloads", "/reports/wind-auction"].map((path) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: "daily",
  }));
}
