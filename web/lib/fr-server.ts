import { readFile } from "node:fs/promises";
import path from "node:path";

export interface FrManifest {
  country: "fr";
  contract_version: string;
  as_of: string;
  generated_at: string;
  units: number;
  sites: number;
  small_area_rows: number;
  total_mw: number;
  files: { name: string; rows: number; bytes: number }[];
  sources: { name: string; licence: string; url: string }[];
}

/** The French manifest, or null before the first French data run. */
export async function loadFranceManifest(): Promise<FrManifest | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "public", "data", "fr", "manifest.json"), "utf8")) as FrManifest;
  } catch {
    return null;
  }
}
