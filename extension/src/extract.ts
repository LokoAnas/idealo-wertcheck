import { findStagingHints, findTemporaryUseHints, hasFurnishedWords } from "../../lib/listing/hints";
import { MAX_LISTING_IMAGES, MAX_LISTING_TEXT } from "../../lib/listing/limits";
import { listingKey, type ListingDraft } from "./shared";

// Reads the page the user is looking at (EXTENSION_SPEC §4.1). No fragile selectors for data: the page
// text goes to the server and the existing extraction finds rent, surcharge and size. Selectors are
// used only for noise (cookie banners) and for picking gallery photos, and both fall back gracefully.

const NOISE = 'nav, footer, header, aside, script, style, noscript, [role="banner"], [role="navigation"], [role="dialog"], [aria-modal="true"]';
const COOKIE = /cookie|consent|datenschutz-?einstellungen|alle akzeptieren|alle ablehnen|privacy settings/i;

/** The main content element: <main>, else [role=main], else the body. */
export function mainElement(doc: Document): HTMLElement {
  return (doc.querySelector("main") ?? doc.querySelector('[role="main"]') ?? doc.body) as HTMLElement;
}

function textOf(el: Element): string {
  // innerText follows layout (hidden text excluded) in a real browser; textContent is the fallback
  const anyEl = el as HTMLElement;
  return (typeof anyEl.innerText === "string" ? anyEl.innerText : el.textContent) ?? "";
}

/** Whitespace-collapsed page text without navigation, footer and cookie-banner lines. */
export function extractPageText(doc: Document, max = MAX_LISTING_TEXT): string {
  const root = mainElement(doc);
  // Drop noise from a copy, so the live page is never touched.
  const clone = root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(NOISE).forEach((n) => n.remove());
  clone.querySelectorAll('[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i]').forEach((n) => n.remove());

  // A detached clone has no layout, so rebuild line breaks from block structure.
  let raw = textOf(clone);
  if (!raw.includes("\n")) {
    raw = [...clone.querySelectorAll("h1,h2,h3,h4,p,li,dt,dd,td,th,div,span")]
      .filter((n) => n.children.length === 0)
      .map((n) => n.textContent ?? "")
      .join("\n");
  }
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l) => l.length > 0 && !(l.length < 140 && COOKIE.test(l)));
  // "keep the beginning" when the description is very long (EXTENSION_SPEC §6)
  return lines.join("\n").slice(0, max);
}

// ── photos ───────────────────────────────────────────────────────────────────

type Candidate = { url: string; width: number; inGallery: boolean; alt: string };

const SKIP = /logo|icon|avatar|sprite|favicon|badge|emoji|placeholder|tracking|pixel|makler|agent|provider|anbieter|portrait|qr/i;
const GALLERY = '[class*="gallery" i], [class*="slider" i], [class*="carousel" i], [class*="slideshow" i], [data-qa*="gallery" i], [id*="gallery" i]';
const MIN_WIDTH = 300;

/** Largest candidate of a srcset: "a.jpg 400w, b.jpg 1200w" → {url: b.jpg, width: 1200}. */
export function largestFromSrcset(srcset: string | null | undefined, base: string): { url: string; width: number } | undefined {
  if (!srcset) return undefined;
  const parts = srcset
    .split(",")
    .map((s) => s.trim().split(/\s+/))
    .filter((p) => p[0])
    .map(([u, d]) => ({ url: u, width: d?.endsWith("w") ? parseInt(d) || 0 : d?.endsWith("x") ? Math.round((parseFloat(d) || 1) * 1000) : 0 }));
  const best = parts.sort((a, b) => b.width - a.width)[0];
  if (!best) return undefined;
  try {
    return { url: new URL(best.url, base).href, width: best.width };
  } catch {
    return undefined;
  }
}

const dedupeKey = (u: string) => {
  try {
    const x = new URL(u);
    return x.host + x.pathname.replace(/\/(resize|crop|thumb)[^/]*\/?/g, "/");
  } catch {
    return u;
  }
};

/** Gallery photos in page order, largest resolution, deduplicated, at most 8. */
export function collectImageUrls(doc: Document, base = doc.location?.href ?? "https://example.invalid/", max = MAX_LISTING_IMAGES): { urls: string[]; captions: string[] } {
  const found: Candidate[] = [];
  const add = (el: Element, url: string | undefined, width: number) => {
    if (!url || url.startsWith("data:") || !/^https?:/.test(url)) return;
    const alt = (el.getAttribute("alt") ?? el.getAttribute("title") ?? "").trim();
    const cls = `${el.getAttribute("class") ?? ""} ${el.id}`;
    if (SKIP.test(url) || SKIP.test(alt) || SKIP.test(cls) || /\.svg(\?|$)/i.test(url)) return;
    found.push({ url, width, inGallery: Boolean(el.closest(GALLERY)), alt });
  };

  // One pass in document order, so page order is kept: <picture> elements and plain <img>s.
  for (const el of Array.from(doc.querySelectorAll("picture, img"))) {
    if (el.tagName === "PICTURE") {
      const sources = Array.from(el.querySelectorAll("source[srcset]"));
      if (sources.length === 0) continue; // its <img> is handled on its own
      const best = sources.map((s) => largestFromSrcset(s.getAttribute("srcset"), base)).filter((x): x is { url: string; width: number } => Boolean(x)).sort((a, b) => b.width - a.width)[0];
      if (best) add(el.querySelector("img") ?? el, best.url, best.width);
      continue;
    }
    const img = el as HTMLImageElement;
    if (img.closest("picture")?.querySelector("source[srcset]")) continue; // the <picture> pass took it
    const natural = img.naturalWidth || Number(img.getAttribute("width")) || 0;
    const fromSet = largestFromSrcset(img.getAttribute("srcset"), base);
    const lazy = img.getAttribute("data-src") ?? img.getAttribute("data-lazy-src") ?? undefined;
    const src = fromSet?.url ?? (lazy ? new URL(lazy, base).href : img.currentSrc || img.getAttribute("src") || undefined);
    const width = Math.max(natural, fromSet?.width ?? 0);
    // Known size under 300 px: icons and thumbnails. Unknown size: keep, the server's checks decide.
    if (width && width < MIN_WIDTH && !fromSet) continue;
    add(img, src ? new URL(src, base).href : undefined, width);
  }

  // Gallery photos first (page order within each group), then the rest.
  const ordered = [...found.filter((c) => c.inGallery), ...found.filter((c) => !c.inGallery)];
  const seen = new Set<string>();
  const urls: string[] = [];
  const captions: string[] = [];
  for (const c of ordered) {
    const key = dedupeKey(c.url);
    if (seen.has(key)) continue;
    seen.add(key);
    urls.push(c.url);
    if (c.alt) captions.push(c.alt);
    if (urls.length >= max) break;
  }
  return { urls, captions };
}

// ── the whole payload ────────────────────────────────────────────────────────

export function isFurnishedPage(doc: Document): boolean {
  return hasFurnishedWords(doc.body?.innerText ?? doc.body?.textContent ?? "");
}

export function extractListing(doc: Document, loc: { href: string; origin: string; pathname: string }, now = new Date()): ListingDraft {
  const pageText = extractPageText(doc);
  const { urls, captions } = collectImageUrls(doc, loc.href);
  const h1 = doc.querySelector("h1")?.textContent?.trim();
  return {
    url: listingKey(loc),
    title: (h1 || doc.title || "").slice(0, 500),
    pageText,
    imageUrls: urls,
    source: "immobilienscout24",
    // Staging can be mentioned in the text, in photo captions, or in alt text.
    stagingHints: findStagingHints(`${pageText}\n${captions.join("\n")}`),
    temporaryUseHints: findTemporaryUseHints(pageText),
    extractedAt: now.toISOString(),
  };
}
