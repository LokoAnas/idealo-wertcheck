import {
  IMAGE_TIMEOUT_MS,
  KEYS,
  MAX_IMAGE_BYTES,
  MESSAGES,
  POST_TIMEOUT_MS,
  REUSE_WINDOW_MS,
  SERVER,
  SEVEN_DAYS_MS,
  isExposeUrl,
  type CheckMessage,
  type CheckResult,
  type ListingImage,
  type LookupResult,
  type ReopenMessage,
  type TabState,
  type ToBackground,
  type UrlMapEntry,
} from "./shared";

// Service worker (EXTENSION_SPEC §4.2, §4.3). It fetches the photos as the user's browser, sends one
// request to the local server and opens the panel. It talks to http://localhost:3000 and nothing else.

type OpenResult = { ok: boolean; mode: "sidepanel" | "drawer" };

/** true only in the test build with EXT_NO_SIDEPANEL=1: behave as a browser without the side panel API */
declare const __FORCE_DRAWER__: boolean;
const FORCE_DRAWER = typeof __FORCE_DRAWER__ !== "undefined" && __FORCE_DRAWER__;

/** Remembered in memory: after a failed side-panel attempt we use the drawer without retrying. */
let cachedMode: "sidepanel" | "drawer" | undefined = FORCE_DRAWER ? "drawer" : undefined;
void chrome.storage.local.get(KEYS.panelMode).then((r) => {
  if (!FORCE_DRAWER) cachedMode = r[KEYS.panelMode] as typeof cachedMode;
});
const pendingOpen = new Map<number, Promise<OpenResult>>();

const setTab = (tabId: number, state: TabState | null) =>
  state ? chrome.storage.session.set({ [KEYS.tab(tabId)]: state }) : chrome.storage.session.remove(KEYS.tab(tabId));

/**
 * Open the side panel. The API only works inside a user gesture, so this must be called synchronously
 * from the click/message handler, before any await (the spike confirmed this works in Brave).
 */
function openPanel(tabId: number | undefined): Promise<OpenResult> {
  if (tabId === undefined) return Promise.resolve({ ok: false, mode: "drawer" });
  if (!chrome.sidePanel?.open || cachedMode === "drawer") return Promise.resolve({ ok: true, mode: "drawer" });
  return chrome.sidePanel.open({ tabId }).then(
    () => ({ ok: true, mode: "sidepanel" as const }),
    () => {
      cachedMode = "drawer"; // can't open here: use the in-page drawer from now on
      void chrome.storage.local.set({ [KEYS.panelMode]: "drawer" });
      return { ok: true, mode: "drawer" as const };
    },
  );
}

// ── remembered listings: URL → session, 7 days ───────────────────────────────
async function readUrlMap(): Promise<Record<string, UrlMapEntry>> {
  const raw = ((await chrome.storage.local.get(KEYS.urlMap))[KEYS.urlMap] ?? {}) as Record<string, UrlMapEntry>;
  const now = Date.now();
  const fresh = Object.fromEntries(Object.entries(raw).filter(([, v]) => now - v.at < SEVEN_DAYS_MS));
  if (Object.keys(fresh).length !== Object.keys(raw).length) await chrome.storage.local.set({ [KEYS.urlMap]: fresh });
  return fresh;
}
async function remember(url: string, entry: UrlMapEntry) {
  const map = await readUrlMap();
  map[url] = entry;
  await chrome.storage.local.set({ [KEYS.urlMap]: map });
}
async function forget(url: string) {
  const map = await readUrlMap();
  delete map[url];
  await chrome.storage.local.set({ [KEYS.urlMap]: map });
}

/** Does the server still have this session? (It keeps listing sessions for 7 days.) */
async function sessionExists(sessionId: string): Promise<boolean> {
  try {
    const res = await fetch(`${SERVER}/api/listing?session=${encodeURIComponent(sessionId)}`, { signal: AbortSignal.timeout(5000) });
    return ((await res.json()) as { exists?: boolean }).exists === true;
  } catch {
    return false;
  }
}

async function lookup(url: string): Promise<LookupResult> {
  const entry = (await readUrlMap())[url];
  if (!entry) return { found: false };
  if (!(await sessionExists(entry.sessionId))) {
    await forget(url);
    return { found: false };
  }
  return { found: true, sessionId: entry.sessionId, at: entry.at };
}

// ── photos ───────────────────────────────────────────────────────────────────
const toBase64 = (buf: ArrayBuffer) => {
  let s = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

async function fetchImage(url: string): Promise<ListingImage | null> {
  try {
    // Host permission lets the service worker read photos the page's own CORS rules would block.
    const res = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS), credentials: "omit" });
    if (!res.ok) return skip(url, `HTTP ${res.status}`);
    const mimeType = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!mimeType.startsWith("image/")) return skip(url, `not an image (${mimeType || "no content-type"})`);
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) return skip(url, `size ${buf.byteLength}`);
    return { mimeType, base64: toBase64(buf) }; // not resized: the server's sharp step does that
  } catch (err) {
    return skip(url, err instanceof Error ? err.message : "failed"); // skipped; the rest continue
  }
}

/** Visible in the service worker console (brave://extensions → Inspect views) when a photo can't be read. */
function skip(url: string, why: string): null {
  let host = url;
  try {
    host = new URL(url).host;
  } catch {
    // keep the raw string
  }
  console.warn(`[wertcheck] photo skipped: ${host} · ${why}`);
  return null;
}

/** Up to four photos at a time, in page order. */
async function fetchImages(urls: string[]): Promise<ListingImage[]> {
  const out: (ListingImage | null)[] = new Array(urls.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, urls.length) }, async () => {
      while (next < urls.length) {
        const i = next++;
        out[i] = await fetchImage(urls[i]);
      }
    }),
  );
  return out.filter((x): x is ListingImage => x !== null);
}

// ── the check ────────────────────────────────────────────────────────────────
async function runCheck(msg: CheckMessage, tabId: number, opened: Promise<OpenResult>): Promise<CheckResult> {
  const { draft } = msg;
  await setTab(tabId, { status: "loading", url: draft.url, title: draft.title });

  // Clicked again within 10 minutes: reuse the session instead of sending the listing again.
  const recent = (await readUrlMap())[draft.url];
  if (recent && Date.now() - recent.at < REUSE_WINDOW_MS && (await sessionExists(recent.sessionId))) {
    await setTab(tabId, { status: "ready", url: draft.url, title: draft.title, sessionId: recent.sessionId });
    return { ok: true, sessionId: recent.sessionId, mode: (await opened).mode, notes: [] };
  }

  const images = await fetchImages(draft.imageUrls);
  // no photos at all (none on the page, or none could be fetched): text-only, with a note
  console.info(`[wertcheck] photos: ${images.length} of ${draft.imageUrls.length} read`);
  const notes = images.length === 0 ? [MESSAGES.noPhotos] : [];

  let res: Response;
  try {
    res = await fetch(`${SERVER}/api/listing`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...draft, images }),
      signal: AbortSignal.timeout(POST_TIMEOUT_MS),
    });
  } catch {
    const mode = (await opened).mode;
    await setTab(tabId, { status: "error", url: draft.url, title: draft.title, message: MESSAGES.serverDown });
    return { ok: false, error: MESSAGES.serverDown, mode };
  }
  if (!res.ok) {
    const mode = (await opened).mode;
    await setTab(tabId, { status: "error", url: draft.url, title: draft.title, message: MESSAGES.serverError });
    return { ok: false, error: MESSAGES.serverError, mode };
  }
  const { sessionId } = (await res.json()) as { sessionId: string };
  await remember(draft.url, { sessionId, at: Date.now(), title: draft.title });
  await setTab(tabId, { status: "ready", url: draft.url, title: draft.title, sessionId, notes });
  return { ok: true, sessionId, mode: (await opened).mode, notes };
}

async function runReopen(msg: ReopenMessage, tabId: number, opened: Promise<OpenResult>): Promise<CheckResult> {
  const found = await lookup(msg.url);
  if (!found.found) return { ok: false, error: MESSAGES.serverError, mode: (await opened).mode };
  await setTab(tabId, { status: "ready", url: msg.url, title: msg.title, sessionId: found.sessionId });
  return { ok: true, sessionId: found.sessionId, mode: (await opened).mode, notes: [] };
}

chrome.runtime.onMessage.addListener((msg: ToBackground, sender, sendResponse) => {
  const tabId = sender.tab?.id;
  switch (msg.type) {
    case "whoami":
      sendResponse({ tabId });
      return false;
    case "lookup":
      void lookup(msg.url).then(sendResponse);
      return true;
    case "check":
    case "reopen": {
      if (tabId === undefined) {
        sendResponse({ ok: false, error: MESSAGES.serverError } satisfies CheckResult);
        return false;
      }
      // Panel first, synchronously: this is the part that needs the user's click.
      const opened = msg.panelAlreadyOpen ? (pendingOpen.get(tabId) ?? Promise.resolve({ ok: true, mode: "sidepanel" as const })) : openPanel(tabId);
      pendingOpen.delete(tabId);
      void (msg.type === "check" ? runCheck(msg, tabId, opened) : runReopen(msg, tabId, opened)).then(sendResponse);
      return true;
    }
  }
  return false;
});

// Toolbar icon (EXTENSION_SPEC §4.4): same flow as the button, also on pages where no button was shown.
chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) return;
  const opened = openPanel(tab.id); // synchronous: this click is the gesture
  pendingOpen.set(tab.id, opened);
  if (isExposeUrl(tab.url)) {
    void chrome.tabs.sendMessage(tab.id, { type: "run-check", panelAlreadyOpen: true }).catch(() => undefined);
  } else {
    void setTab(tab.id, null); // the panel then shows "Open a furnished listing on ImmoScout24…"
  }
  void opened.then((r) => {
    if (r.mode === "drawer" && tab.id !== undefined) void chrome.tabs.sendMessage(tab.id, { type: "open-drawer", tabId: tab.id }).catch(() => undefined);
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void setTab(tabId, null);
  pendingOpen.delete(tabId);
});
