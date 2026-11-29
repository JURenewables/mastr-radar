import type { Metadata } from "next";
import { Manrope } from "next/font/google";

import { Footer } from "@/components/layout/Footer";
import { StaleDataBanner } from "@/components/layout/StaleDataBanner";
import { loadExplorerData } from "@/lib/data";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Wattlas · The atlas of Germany's energy transition",
  description:
    "Renewables, auctions, costs, grid and markets in Germany, from the Marktstammdatenregister and other open data. Maps, charts and an MCP server for AI, updated daily.",
  openGraph: { siteName: "Wattlas", type: "website", locale: "en_GB" },
  twitter: { card: "summary_large_image" },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const data = await loadExplorerData();
  const asOf = data.ok ? data.manifest.as_of : null;
  return (
    <html lang="en" className={`${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {asOf && <StaleDataBanner asOf={asOf} />}
        {children}
        <Footer />
      </body>
    </html>
  );
}
