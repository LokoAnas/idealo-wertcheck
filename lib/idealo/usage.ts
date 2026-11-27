import fs from "node:fs";
import path from "node:path";
import { getEnv } from "../env";

// Persistent daily call counter (SPEC §7.4). Survives dev-server restarts so
// repeated test runs can't silently burn the 500 calls/day trial budget.

const FILE = path.join(process.cwd(), ".cache", "idealo-usage.json");

type UsageFile = { date: string; count: number };

function today(): string {
  return new Date().toISOString().slice(0, 10); // UTC day
}

function read(): UsageFile {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<UsageFile>;
    if (raw.date === today() && typeof raw.count === "number") {
      return { date: raw.date, count: raw.count };
    }
  } catch {
    // missing or unreadable: start fresh
  }
  return { date: today(), count: 0 };
}

function write(u: UsageFile): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(u));
}

export type UsageStatus = {
  used: number;
  budget: number;
  fraction: number;
  /** >= 80% of budget: amber warning */
  warn: boolean;
  /** >= 96% of budget: stop live calls, use cache/replay */
  exhausted: boolean;
};

export function getUsage(): UsageStatus {
  const budget = getEnv().IDEALO_DAILY_BUDGET;
  const { count } = read();
  const fraction = count / budget;
  return {
    used: count,
    budget,
    fraction,
    warn: fraction >= 0.8,
    exhausted: fraction >= 0.96,
  };
}

export function incrementUsage(by = 1): UsageStatus {
  const u = read();
  u.count += by;
  write(u);
  return getUsage();
}
