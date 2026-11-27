import { bindTheme, syncThemeFromWebsite } from "./theme";
import { KEYS, MESSAGES, SERVER, type TabState } from "./shared";

// The side panel page (and the drawer's inner page) (EXTENSION_SPEC §3, §4.3). It only decides what
// to show for the current tab and frames the local server's /panel route. All the UI that matters is
// the website's, loaded in the iframe.

const params = new URLSearchParams(location.search);
const fixedTab = params.get("tab") ? Number(params.get("tab")) : undefined;
const via = params.get("via") ?? "sidepanel";
const root = document.getElementById("root")!;
bindTheme(document.documentElement);
syncThemeFromWebsite();

let shown = ""; // what the iframe currently points at, so a re-render doesn't reload it

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function banner(tone: "info" | "error", title: string | null, message: string, action?: { id: string; label: string }) {
  shown = "";
  root.innerHTML = `
    <div class="wc-screen" style="padding:16px">
      <div class="wc-banner" data-tone="${tone}" role="${tone === "error" ? "alert" : "status"}">
        <div class="wc-banner-body">${title ? `<div class="wc-banner-title">${esc(title)}</div>` : ""}<div>${esc(message)}</div></div>
        ${action ? `<button type="button" class="wc-btn wc-btn--secondary wc-btn--small" id="${action.id}">${esc(action.label)}</button>` : ""}
      </div>
    </div>`;
}

function skeleton(text: string) {
  shown = "";
  root.innerHTML = `
    <div class="wc-screen" style="padding:16px">
      <div class="wc-stage" role="status"><span class="wc-pulse" aria-hidden="true"></span>${esc(text)}</div>
      <div class="wc-skel-rows" aria-hidden="true">${[0, 1, 2].map((i) => `<div class="wc-skel-row"><span class="wc-skel wc-skel-thumb"></span><div style="display:grid;gap:8px"><span class="wc-skel" style="width:${62 - i * 9}%"></span><span class="wc-skel" style="width:34%;height:12px"></span></div><span class="wc-skel" style="height:36px"></span></div>`).join("")}</div>
    </div>`;
}

function frame(sessionId: string, notes: string[] = []) {
  const src = `${SERVER}/panel?session=${encodeURIComponent(sessionId)}&via=${encodeURIComponent(via)}`;
  const key = src + notes.join("|");
  if (shown === key) return;
  shown = key;
  // Notes from the extension (e.g. no photos could be read) sit above the website's panel, in the same banner style.
  const bar = notes.length
    ? `<div class="wc-banner" data-tone="info" role="status" style="margin:12px 16px"><div class="wc-banner-body">${notes.map(esc).join("<br>")}</div></div>`
    : "";
  root.innerHTML = `${bar}<iframe id="frame" title="Wertcheck" allow="clipboard-write" src="${src}"></iframe>`;
}

async function currentTabId(): Promise<number | undefined> {
  if (fixedTab !== undefined) return fixedTab;
  const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return t?.id;
}

async function render() {
  const tabId = await currentTabId();
  const state = tabId === undefined ? undefined : ((await chrome.storage.session.get(KEYS.tab(tabId)))[KEYS.tab(tabId)] as TabState | undefined);
  if (!state) return banner("info", null, MESSAGES.notAListing);
  if (state.status === "loading") return skeleton("Reading this listing…");
  if (state.status === "error") {
    banner("error", null, state.message, { id: "retry", label: "Try again" });
    document.getElementById("retry")?.addEventListener("click", () => void chrome.tabs.sendMessage(tabId!, { type: "run-check", panelAlreadyOpen: true }));
    return;
  }
  frame(state.sessionId, state.notes);
}

chrome.storage.onChanged.addListener((_c, area) => area === "session" && void render());
if (fixedTab === undefined) {
  chrome.tabs.onActivated.addListener(() => void render());
  chrome.tabs.onUpdated.addListener((_id, info) => info.url && void render());
}
void render();
