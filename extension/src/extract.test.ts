// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { collectImageUrls, extractListing, extractPageText, isFurnishedPage, largestFromSrcset } from "./extract";

const page = (body: string, head = "") => {
  document.documentElement.innerHTML = `<head><title>Exposé</title>${head}</head><body>${body}</body>`;
  return document;
};
const loc = { href: "https://www.immobilienscout24.de/expose/123?x=1#y", origin: "https://www.immobilienscout24.de", pathname: "/expose/123" };

describe("page text", () => {
  it("keeps the listing, drops navigation, footer and cookie-banner lines", () => {
    const d = page(`
      <nav>Startseite Mieten Kaufen</nav>
      <div id="cookie-banner">Wir verwenden Cookies. Alle akzeptieren</div>
      <main><h1>Möblierte Wohnung</h1><p>40 m², 1.250 € Kaltmiete</p><p>Cookie-Einstellungen</p><footer>Impressum</footer></main>`);
    const t = extractPageText(d);
    expect(t).toContain("Möblierte Wohnung");
    expect(t).toContain("1.250 € Kaltmiete");
    expect(t).not.toContain("Startseite");
    expect(t).not.toContain("Impressum");
    expect(t).not.toMatch(/akzeptieren|Cookie-Einstellungen/);
  });

  it("falls back to the whole body when there is no <main>", () => {
    expect(extractPageText(page("<div><p>Nur Text 40 m²</p></div>"))).toContain("Nur Text 40 m²");
  });

  it("truncates at 30,000 characters, keeping the beginning", () => {
    const t = extractPageText(page(`<main><p>START</p><p>${"x".repeat(40_000)}</p></main>`));
    expect(t.length).toBe(30_000);
    expect(t.startsWith("START")).toBe(true);
  });

  it("collapses whitespace", () => {
    expect(extractPageText(page("<main><p>a    b   c</p>\n\n\n<p>d</p></main>"))).toBe("a b c\nd");
  });
});

describe("photos", () => {
  it("takes the largest srcset candidate", () => {
    expect(largestFromSrcset("a.jpg 400w, b.jpg 1200w, c.jpg 800w", "https://h.example/p/")).toEqual({ url: "https://h.example/p/b.jpg", width: 1200 });
    expect(largestFromSrcset("", "https://h.example/")).toBeUndefined();
  });

  it("collects gallery photos first, in order, deduplicated, at most 8", () => {
    const imgs = Array.from({ length: 12 }, (_, i) => `<img width="800" src="https://pics.example/g/${i}.jpg">`).join("");
    const d = page(`<img width="800" src="https://pics.example/other/side.jpg"><div class="gallery-slider">${imgs}<img width="800" src="https://pics.example/g/0.jpg"></div>`);
    const { urls } = collectImageUrls(d, loc.href);
    expect(urls).toHaveLength(8);
    expect(urls[0]).toBe("https://pics.example/g/0.jpg");
    expect(urls[7]).toBe("https://pics.example/g/7.jpg");
    expect(urls).not.toContain("https://pics.example/other/side.jpg"); // outside the gallery comes after the 8 gallery photos
    expect(new Set(urls).size).toBe(8);
  });

  it("skips logos, icons, agent photos, tiny images, data URLs and SVGs", () => {
    const d = page(`<div class="gallery">
      <img width="800" src="https://p.example/logo.png"><img width="800" src="https://p.example/a.svg">
      <img width="120" src="https://p.example/thumb.jpg"><img width="800" alt="Makler Foto" src="https://p.example/m.jpg">
      <img width="800" src="data:image/png;base64,AAAA"><img width="800" src="https://p.example/real.jpg"></div>`);
    expect(collectImageUrls(d, loc.href).urls).toEqual(["https://p.example/real.jpg"]);
  });

  it("uses srcset on <img> and <picture><source>, and lazy data-src", () => {
    const d = page(`<div class="gallery">
      <img srcset="https://p.example/s1.jpg 400w, https://p.example/l1.jpg 1600w" src="https://p.example/s1.jpg">
      <picture><source srcset="https://p.example/l2.jpg 1400w, https://p.example/s2.jpg 300w"><img src="https://p.example/s2.jpg" width="300"></picture>
      <img data-src="/lazy/3.jpg" width="900"></div>`);
    expect(collectImageUrls(d, loc.href).urls).toEqual(["https://p.example/l1.jpg", "https://p.example/l2.jpg", "https://www.immobilienscout24.de/lazy/3.jpg"]);
  });

  it("images with no known size are kept (the server judges them)", () => {
    const d = page(`<div class="gallery"><img src="https://p.example/unsized.jpg"></div>`);
    expect(collectImageUrls(d, loc.href).urls).toEqual(["https://p.example/unsized.jpg"]);
  });
});

describe("the whole payload", () => {
  const d = () =>
    page(`<main><h1>Möblierte 1-Zimmer-Wohnung</h1>
      <p>Auf Zeit, befristet bis März. Unbefristet ist die Alternative nicht.</p><p>Fotos mit KI bearbeitet.</p>
      <div class="gallery"><img width="800" alt="Visualisierung Wohnzimmer" src="https://p.example/1.jpg"></div></main>`);

  it("builds the ListingDraft: key without query/hash, title, hints from text and captions", () => {
    const p = extractListing(d(), loc, new Date("2026-11-27T12:00:00Z"));
    expect(p.url).toBe("https://www.immobilienscout24.de/expose/123");
    expect(p.title).toBe("Möblierte 1-Zimmer-Wohnung");
    expect(p.source).toBe("immobilienscout24");
    expect(p.imageUrls).toEqual(["https://p.example/1.jpg"]);
    expect(p.stagingHints).toEqual(expect.arrayContaining(["mit KI bearbeitet", "Visualisierung"])); // text and alt caption
    expect(p.temporaryUseHints).toEqual(expect.arrayContaining(["auf Zeit", "befristet"]));
    expect(p.extractedAt).toBe("2026-11-27T12:00:00.000Z");
  });

  it("detects furnished wording", () => {
    expect(isFurnishedPage(d())).toBe(true);
    expect(isFurnishedPage(page("<main><h1>Helle Wohnung</h1><p>Leer</p></main>"))).toBe(false);
    expect(isFurnishedPage(page("<main><p>Fully furnished flat</p></main>"))).toBe(true);
  });

  it("falls back to document.title without an h1", () => {
    expect(extractListing(page("<main><p>x</p></main>"), loc).title).toBe("Exposé");
  });
});
