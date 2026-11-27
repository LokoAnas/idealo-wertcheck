import type { ListingPayload } from "../../lib/listing/schema";

// Constants and message types shared by the extension's scripts (EXTENSION_SPEC §3).

/** The only server the extension talks to. */
/** Where the Wertcheck server lives: set at build time (EXT_SERVER), http://localhost:3000 for a local build. */
declare const __SERVER__: string;
export const SERVER: string = typeof __SERVER__ !== "undefined" ? __SERVER__ : "http://localhost:3000";
const LOCAL = new URL(SERVER).hostname === "localhost";

export const KEYS = {
  /** chrome.storage.session: per tab, what the panel should show */
  tab: (tabId: number) => `tab:${tabId}`,
  /** chrome.storage.local: listing URL → session (7 days) */
  urlMap: "urlMap",
  /** chrome.storage.local: "sidepanel" | "drawer" */
  panelMode: "panelMode",
  /** chrome.storage.local: "light" | "dark", the one choice for every extension surface */
  theme: "theme",
} as const;

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const REUSE_WINDOW_MS = 10 * 60 * 1000;
export const IMAGE_TIMEOUT_MS = 10_000;
export const POST_TIMEOUT_MS = 20_000;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
/** After this long without an answer, suggest lowering Brave Shields. */
export const SHIELDS_HINT_MS = 10_000;

export type ListingImage = { mimeType: string; base64: string };
/** What the content script extracts; the service worker adds the photos. */
export type ListingDraft = Omit<ListingPayload, "images">;

export type TabState =
  | { status: "loading"; url: string; title: string }
  | { status: "ready"; url: string; title: string; sessionId: string; notes?: string[] }
  | { status: "error"; url: string; title: string; message: string };

export type UrlMapEntry = { sessionId: string; at: number; title: string };

// content → background
export type CheckMessage = { type: "check"; draft: ListingDraft; panelAlreadyOpen?: boolean };
export type LookupMessage = { type: "lookup"; url: string };
export type WhoAmIMessage = { type: "whoami" };
export type ReopenMessage = { type: "reopen"; url: string; title: string; panelAlreadyOpen?: boolean };
export type ToBackground = CheckMessage | LookupMessage | WhoAmIMessage | ReopenMessage;

export type CheckResult =
  | { ok: true; sessionId: string; mode: "sidepanel" | "drawer"; notes: string[] }
  | { ok: false; error: string; mode?: "sidepanel" | "drawer" };
export type LookupResult = { found: false } | { found: true; sessionId: string; at: number };

// background → content
export type RunCheckMessage = { type: "run-check"; panelAlreadyOpen?: boolean };
export type OpenDrawerMessage = { type: "open-drawer"; tabId: number };

export const MESSAGES = {
  serverDown: LOCAL ? "Wertcheck server isn't running. Start it with npm run dev." : "Can't reach Wertcheck right now. Try again in a moment.",
  serverError: "Something went wrong reading this listing. Try again.",
  noPhotos: "No photos could be read; using the listing text only.",
  shields: "If nothing happens, try lowering Brave Shields for this site.",
  notAListing: "Open a furnished listing on ImmoScout24 to check its surcharge.",
  transparency: "Only this listing's text and photos are sent to your Wertcheck server.",
} as const;

/** true only in the test build (EXT_E2E=1), which also accepts the local stand-in listing page */
declare const __E2E__: boolean;
const E2E = typeof __E2E__ !== "undefined" && __E2E__;

export const isExposeUrl = (url: string | undefined): boolean => {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (E2E && u.origin === SERVER && u.pathname.startsWith("/api/spike/listing")) return true;
    return u.hostname === "www.immobilienscout24.de" && u.pathname.startsWith("/expose/");
  } catch {
    return false;
  }
};

/** URL without query and hash: the key a listing is remembered by. */
export const listingKey = (loc: { origin: string; pathname: string }) => loc.origin + loc.pathname;
