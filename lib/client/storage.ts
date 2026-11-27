// Browser refresh mid-flow (SPEC §11 #36): keep a copy of the NON-sensitive parts of the flow.
// Never stored: pasted text, file names, letter fields (names, addresses).

const KEY = "wertcheck.flow.v1";

export function saveFlow(snapshot: unknown): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    // storage blocked or full: the app works without it
  }
}

export function loadFlow<T>(): T | undefined {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

export function clearFlow(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}
