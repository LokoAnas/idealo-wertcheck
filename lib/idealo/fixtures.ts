import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { ItemCategory } from "../types";
import { normalizeQuery } from "./cache";
import type { SearchResult } from "./types";

// record/replay fixtures (SPEC §7.5): fixtures/idealo/<hash>.json, committed to the repo.

const DIR = path.join(process.cwd(), "fixtures", "idealo");

export type Fixture = {
  query: string;
  marketplace: string;
  category: ItemCategory;
  recordedAt: string;
  results: SearchResult[];
};

const hash = (query: string, marketplace: string) =>
  crypto
    .createHash("sha1")
    .update(`${normalizeQuery(query)}|${marketplace.toUpperCase()}`)
    .digest("hex")
    .slice(0, 16);

export function writeFixture(f: Omit<Fixture, "recordedAt">): void {
  fs.mkdirSync(DIR, { recursive: true });
  const body: Fixture = {
    ...f,
    recordedAt: new Date().toISOString(),
    results: f.results.map(({ productRef: _drop, ...rest }) => rest),
  };
  fs.writeFileSync(path.join(DIR, `${hash(f.query, f.marketplace)}.json`), JSON.stringify(body, null, 2));
}

export function readFixture(query: string, marketplace: string): Fixture | undefined {
  try {
    return JSON.parse(fs.readFileSync(path.join(DIR, `${hash(query, marketplace)}.json`), "utf8")) as Fixture;
  } catch {
    return undefined;
  }
}

/** Closest fixture for a category when the exact query was never recorded. */
export function readNearestFixture(category: ItemCategory, marketplace: string): Fixture | undefined {
  let files: string[] = [];
  try {
    files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json"));
  } catch {
    return undefined;
  }
  for (const f of files) {
    try {
      const fx = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as Fixture;
      if (fx.category === category && fx.marketplace.toUpperCase() === marketplace.toUpperCase() && fx.results.length) {
        return fx;
      }
    } catch {
      // skip unreadable fixture
    }
  }
  return undefined;
}
