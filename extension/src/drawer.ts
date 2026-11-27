import { bindTheme } from "./theme";
import tokensCss from "../../shared/tokens.css";

// Fallback panel: a drawer inside the listing page (EXTENSION_SPEC §4.3). Used automatically when the
// browser can't open the side panel. Shadow DOM, so the site's CSS can't touch it and ours can't leak.
// It frames an extension page (panel.html) which frames the local server: the spike showed this
// also loads under a restrictive page CSP.

const HOST_ID = "wertcheck-drawer-host";
let hostEl: HTMLElement | null = null;
let onKey: ((e: KeyboardEvent) => void) | null = null;

export function isDrawerOpen(): boolean {
  return Boolean(hostEl?.isConnected);
}

export function closeDrawer(): void {
  if (onKey) document.removeEventListener("keydown", onKey, true);
  onKey = null;
  hostEl?.remove();
  hostEl = null;
}

export function openDrawer(tabId: number): void {
  if (isDrawerOpen()) return;
  const host = document.createElement("div");
  host.id = HOST_ID;
  const root = host.attachShadow({ mode: "open" });
  const src = chrome.runtime.getURL(`panel.html?tab=${tabId}&via=drawer`);
  root.innerHTML = `
    <style>
      ${tokensCss.replace(/:root/g, ":host")}
      :host { all: initial; }
      .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: 420px; max-width: 100vw; z-index: 2147483647;
        background: var(--paper); color: var(--ink); border-left: 1.5px solid var(--ink);
        font-family: Archivo, system-ui, -apple-system, "Segoe UI", sans-serif; display: flex; flex-direction: column;
        transform: translateX(0); animation: slide 240ms ease-out both; }
      @keyframes slide { from { transform: translateX(100%); } }
      @media (prefers-reduced-motion: reduce) { .drawer { animation: none; } }
      header { display: flex; align-items: center; gap: var(--space-12); padding: var(--space-12) var(--space-16); border-bottom: 1px solid var(--line); }
      .brand { font-weight: 700; font-stretch: 125%; font-size: 16px; }
      .feature { color: var(--ink-muted); font-size: 14px; margin-right: auto; }
      button { font: inherit; cursor: pointer; background: transparent; color: var(--ink); border: 1.5px solid var(--field-border);
        border-radius: var(--radius-button); width: 36px; height: 36px; font-size: 20px; line-height: 1; }
      button:hover { background: var(--surface); }
      button:focus-visible { outline: 3px solid var(--fair-yellow); outline-offset: 2px; box-shadow: 0 0 0 2px var(--ink); }
      iframe { flex: 1; width: 100%; border: 0; background: var(--paper); }
    </style>
    <aside class="drawer" role="complementary" aria-label="Wertcheck">
      <header>
        <span class="brand">Wertcheck</span><span class="feature">Möbliert-Check</span>
        <button type="button" id="close" aria-label="Close panel">×</button>
      </header>
      <iframe title="Wertcheck" allow="clipboard-write" src="${src}"></iframe>
    </aside>`;
  root.getElementById("close")?.addEventListener("click", closeDrawer);
  onKey = (e) => e.key === "Escape" && closeDrawer();
  document.addEventListener("keydown", onKey, true);
  document.documentElement.appendChild(host);
  hostEl = host;
  bindTheme(host);
}
