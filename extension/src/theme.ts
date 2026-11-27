import { KEYS, SERVER } from "./shared";

// One light/dark choice for everything the extension draws (EXTENSION_SPEC §4.7). The choice is made with the
// toggle in the website's header (also inside the panel); the panel page copies it into chrome.storage.local,
// and every extension surface (side panel page, drawer, the button on the listing) follows that value.

export type Theme = "light" | "dark";
const isTheme = (v: unknown): v is Theme => v === "light" || v === "dark";

/** Keep `el.dataset.theme` in step with the saved choice. No saved choice: light (the default; the OS setting is not followed). */
export function bindTheme(el: HTMLElement): void {
  const set = (v: unknown) => {
    if (isTheme(v)) {
      el.dataset.theme = v;
      el.style.colorScheme = v;
    }
  };
  void chrome.storage.local.get(KEYS.theme).then((r) => set(r[KEYS.theme]));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEYS.theme]) set(changes[KEYS.theme].newValue);
  });
}

export const saveTheme = (theme: Theme) => chrome.storage.local.set({ [KEYS.theme]: theme });

/** Panel page only: take the choice from the framed website, and the server's copy at start. */
export function syncThemeFromWebsite(): void {
  window.addEventListener("message", (e: MessageEvent) => {
    if (e.origin !== SERVER || e.data?.type !== "wertcheck-theme" || !isTheme(e.data.theme)) return;
    void saveTheme(e.data.theme);
  });
  void fetch(`${SERVER}/api/preferences`, { signal: AbortSignal.timeout(3000) })
    .then((r) => (r.ok ? r.json() : undefined))
    .then((p: { theme?: unknown } | undefined) => {
      if (p && isTheme(p.theme)) void saveTheme(p.theme);
    })
    .catch(() => undefined); // server not running: keep what we have
}
