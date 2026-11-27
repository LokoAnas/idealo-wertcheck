// SPEC §8: never log file payloads or lease text. Only event names, counts, timings, error types.
type Fields = Record<string, string | number | boolean | undefined>;

export function log(event: string, fields: Fields = {}): void {
  const parts = Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v}`);
  console.log(`[wertcheck] ${event}${parts.length ? " " + parts.join(" ") : ""}`);
}

/** Error class name only. Messages can echo user content. */
export const errType = (err: unknown): string => (err instanceof Error ? err.name : "unknown");
