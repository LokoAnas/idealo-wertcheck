import { bindTheme } from "./theme";
import tokensCss from "../../shared/tokens.css";
import { closeDrawer, isDrawerOpen, openDrawer } from "./drawer";
import { extractListing, isFurnishedPage } from "./extract";
import {
  MESSAGES,
  SHIELDS_HINT_MS,
  isExposeUrl,
  listingKey,
  type CheckMessage,
  type CheckResult,
  type LookupResult,
  type OpenDrawerMessage,
  type ReopenMessage,
  type RunCheckMessage,
} from "./shared";

// Content script (EXTENSION_SPEC §4.1). Runs on ImmoScout24 exposés. Reads nothing until the user
// clicks, and only reads this page.

const HOST_ID = "wertcheck-button-host";
const de = (chrome.i18n?.getUILanguage?.() ?? navigator.language ?? "en").toLowerCase().startsWith("de");
const T = de
  ? { check: "Möblierungszuschlag prüfen", checking: "Wird geprüft…", reopen: "Prüfung wieder öffnen", again: "Neu prüfen", retry: "Erneut versuchen", via: "via idealo Wertcheck", last: "Zuletzt geprüft am" }
  : { check: "Check furniture surcharge", checking: "Checking…", reopen: "Reopen your check", again: "Check again", retry: "Try again", via: "via idealo Wertcheck", last: "Last checked on" };

type Phase = { kind: "idle" } | { kind: "running" } | { kind: "reopen"; at: number } | { kind: "error"; message: string; hint?: boolean };

let phase: Phase = { kind: "idle" };
let running = false;
let myTabId: number | undefined;
let currentKey = "";
let lookedUp = false;
let ui: { host: HTMLElement; render: () => void } | null = null;

const dateLabel = (at: number) => new Date(at).toLocaleDateString(de ? "de-DE" : "en-GB", { day: "numeric", month: "short" });

// ── fonts: Archivo from Google Fonts into the page head (fonts can't be declared inside a shadow root)
function ensureFont() {
  if (document.getElementById("wertcheck-font")) return;
  const l = document.createElement("link");
  l.id = "wertcheck-font";
  l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap";
  document.head.appendChild(l); // if the site's CSP blocks it, the system stack below still looks intentional
}

// ── the button ───────────────────────────────────────────────────────────────
function buildUi(): NonNullable<typeof ui> {
  const host = document.createElement("div");
  host.id = HOST_ID;
  bindTheme(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      ${tokensCss.replace(/:root/g, ":host")}
      :host { all: initial; display: block; }
      .wrap { font-family: Archivo, system-ui, -apple-system, "Segoe UI", sans-serif; margin: var(--space-12) 0; color: var(--ink); }
      button.main { font: inherit; font-weight: 500; font-size: 16px; line-height: 1.2; cursor: pointer; display: inline-flex; flex-direction: column; align-items: flex-start;
        background: var(--fair-yellow); color: var(--on-yellow); border: 1.5px solid var(--ink); border-radius: var(--radius-button);
        padding: 10px var(--space-24); min-height: 48px; text-align: left; transition: background-color 120ms ease-out, transform 120ms ease-out; }
      button.main:hover { background: color-mix(in srgb, var(--fair-yellow) 88%, #fff); }
      button.main:active { transform: translateY(1px); }
      button.main:disabled { background: var(--line); border-color: var(--line); color: var(--ink-muted); cursor: progress; transform: none; }
      button:focus-visible { outline: 3px solid var(--fair-yellow); outline-offset: 2px; box-shadow: 0 0 0 2px var(--ink); }
      .sub { font-size: 12px; font-weight: 400; opacity: 0.8; margin-top: 2px; }
      .row { display: flex; align-items: center; gap: var(--space-16); flex-wrap: wrap; }
      .link { font: inherit; font-size: 14px; background: none; border: 0; padding: 4px 0; color: var(--ink); text-decoration: underline;
        text-underline-offset: 3px; text-decoration-thickness: 1.5px; cursor: pointer; }
      .msg { margin-top: var(--space-8); max-width: 52ch; font-size: 14px; padding: var(--space-8) var(--space-12); border: 1.5px solid var(--over-red);
        border-radius: var(--radius-input); background: var(--surface); }
      .hint { margin-top: var(--space-8); max-width: 52ch; font-size: 14px; color: var(--ink-muted); }
    </style>
    <div class="wrap"><div class="row"><button type="button" class="main" id="go"></button><button type="button" class="link" id="again" hidden></button></div>
      <div class="msg" id="msg" role="alert" hidden></div><div class="hint" id="hint" role="status" hidden></div></div>`;

  const $ = <T extends HTMLElement>(id: string) => root.getElementById(id) as T;
  const go = $<HTMLButtonElement>("go");
  const again = $<HTMLButtonElement>("again");
  const msg = $("msg");
  const hint = $("hint");

  const render = () => {
    const p = phase;
    const label = p.kind === "running" ? T.checking : p.kind === "reopen" ? T.reopen : T.check;
    const sub = p.kind === "reopen" ? `${T.last} ${dateLabel(p.at)} · ${T.via}` : T.via;
    go.innerHTML = `<span>${label}</span><span class="sub">${sub}</span>`;
    go.disabled = p.kind === "running";
    again.hidden = p.kind !== "reopen";
    again.textContent = T.again;
    msg.hidden = p.kind !== "error";
    msg.textContent = p.kind === "error" ? p.message : "";
    hint.hidden = !(p.kind === "error" && p.hint) && !(p.kind === "running" && shieldsHint);
    hint.textContent = MESSAGES.shields;
    if (p.kind === "error") go.firstElementChild!.textContent = T.retry;
  };

  go.addEventListener("click", () => void onClick(phase.kind === "reopen" ? "reopen" : "check"));
  again.addEventListener("click", () => void onClick("check"));
  return { host, render };
}

let shieldsHint = false;

function place(host: HTMLElement) {
  if (host.isConnected) return;
  const h1 = document.querySelector("h1");
  if (h1) {
    host.style.cssText = "";
    h1.insertAdjacentElement("afterend", host);
  } else {
    // no heading found: float at the bottom right
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483646;background:var(--paper,#fff);padding:8px;border-radius:8px;box-shadow:0 2px 12px rgba(0,0,0,.2)";
    document.body.appendChild(host);
  }
}

// ── the check ────────────────────────────────────────────────────────────────
async function onClick(kind: "check" | "reopen", opts: { panelAlreadyOpen?: boolean } = {}) {
  if (running) return; // a check is already running (EXTENSION_SPEC §6)
  running = true;
  shieldsHint = false;
  phase = { kind: "running" };
  ui?.render();
  const slow = setTimeout(() => {
    shieldsHint = true;
    ui?.render();
  }, SHIELDS_HINT_MS);

  try {
    // Everything that needs the user's click happens in this same tick: read the page, then message.
    const message: CheckMessage | ReopenMessage =
      kind === "reopen"
        ? { type: "reopen", url: listingKey(location), title: document.querySelector("h1")?.textContent?.trim() ?? document.title, panelAlreadyOpen: opts.panelAlreadyOpen }
        : { type: "check", draft: extractListing(document, location), panelAlreadyOpen: opts.panelAlreadyOpen };
    const res = (await chrome.runtime.sendMessage(message)) as CheckResult | undefined;
    if (!res) throw new Error("no answer");
    if (res.ok) {
      phase = { kind: "reopen", at: Date.now() };
      if (res.mode === "drawer" && myTabId !== undefined) openDrawer(myTabId);
    } else {
      phase = { kind: "error", message: res.error, hint: res.error !== MESSAGES.serverDown };
      if (res.mode === "drawer" && myTabId !== undefined) openDrawer(myTabId);
    }
  } catch {
    phase = { kind: "error", message: MESSAGES.serverError, hint: true };
  } finally {
    clearTimeout(slow);
    running = false;
    ui?.render();
  }
}

// ── lifecycle: detect, place, follow single-page navigation ──────────────────
async function lookup() {
  if (lookedUp) return;
  lookedUp = true;
  try {
    const r = (await chrome.runtime.sendMessage({ type: "lookup", url: listingKey(location) })) as LookupResult | undefined;
    if (r?.found && phase.kind === "idle") {
      phase = { kind: "reopen", at: r.at };
      ui?.render();
    }
  } catch {
    // extension reloaded or server down: stay on the normal button
  }
}

function sync() {
  if (!isExposeUrl(location.href)) return unmount();
  const key = listingKey(location);
  if (key !== currentKey) {
    // another listing without a page reload: start over, never duplicate the button
    unmount();
    currentKey = key;
    phase = { kind: "idle" };
    lookedUp = false;
  }
  if (!isFurnishedPage(document)) {
    // not described as furnished: no button; the toolbar icon still works
    if (ui?.host.isConnected) ui.host.remove();
    return;
  }
  ensureFont();
  ui ??= buildUi();
  place(ui.host);
  ui.render();
  void lookup();
}

function unmount() {
  ui?.host.remove();
  ui = null;
  currentKey = "";
  closeDrawer();
}

let timer: ReturnType<typeof setTimeout> | undefined;
const debounced = () => {
  clearTimeout(timer);
  timer = setTimeout(sync, 300);
};

chrome.runtime.onMessage.addListener((msg: RunCheckMessage | OpenDrawerMessage) => {
  if (msg.type === "run-check") void onClick("check", { panelAlreadyOpen: msg.panelAlreadyOpen });
  if (msg.type === "open-drawer") openDrawer(msg.tabId);
});

void (async () => {
  try {
    myTabId = ((await chrome.runtime.sendMessage({ type: "whoami" })) as { tabId?: number } | undefined)?.tabId;
  } catch {
    // fine: only the drawer fallback needs it
  }
})();

sync();
new MutationObserver(debounced).observe(document.documentElement, { childList: true, subtree: true });
window.addEventListener("popstate", debounced);
// pushState/replaceState change the URL without a DOM change or popstate (and the page's history isn't reachable
// from a content script): the Navigation API reports them, and a light URL check covers browsers without it.
(window as unknown as { navigation?: EventTarget }).navigation?.addEventListener("navigatesuccess", debounced);
let lastHref = location.href;
setInterval(() => {
  if (location.href !== lastHref) {
    lastHref = location.href;
    debounced();
  }
}, 1000);
void isDrawerOpen; // (referenced so the drawer module stays bundled for the fallback path)
