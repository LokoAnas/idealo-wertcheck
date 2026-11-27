import fs from "node:fs";
import path from "node:path";
import type { SearchResult } from "./types";

// Query cache (SPEC §7.4): .cache/idealo-cache.json, TTL 24 h, key = normalized query + marketplace.
// Stored results never carry productRef (it is short-lived).

const FILE = path.join(process.cwd(), ".cache", "idealo-cache.json");
const TTL_MS = 24 * 60 * 60 * 1000;

type Entry = { at: number; results: SearchResult[] };
type CacheFile = Record<string, Entry>;

export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ");
}

export function cacheKey(query: string, marketplace: string): string {
  return `${normalizeQuery(query)}|${marketplace.toUpperCase()}`;
}

function read(): CacheFile {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8")) as CacheFile;
  } catch {
    return {};
  }
}

export function cacheGet(key: string, now = Date.now()): SearchResult[] | undefined {
  const e = read()[key];
  if (!e || now - e.at > TTL_MS) return undefined;
  return e.results;
}

export function cacheSet(key: string, results: SearchResult[], now = Date.now()): void {
  const all = read();
  all[key] = { at: now, results: results.map(({ productRef: _drop, ...rest }) => rest) };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all));
}
