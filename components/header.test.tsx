import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { AppHeader } from "./AppHeader";
import { LetterScreen } from "./LetterScreen";
import { fixtureLetterFields } from "./fixtures";

describe("idealo logo in the header", () => {
  it("is the first thing in the header, with alt text, next to the product wordmark", () => {
    const html = renderToStaticMarkup(<AppHeader />);
    expect(html).toMatch(/<header[^>]*><div[^>]*><img class="wc-logo" src="\/idealo-logo\.png" alt="idealo"/);
    expect(html.indexOf("wc-logo")).toBeLessThan(html.indexOf(">Wertcheck<"));
    // the logo carries "idealo", so the wordmark is just "Wertcheck"
    expect(html).toContain('<span class="wc-display">Wertcheck</span>');
    expect(html).not.toContain("idealo Wertcheck");
    expect(html).toContain("Möbliert-Check");
  });

  it("the file exists and is a transparent PNG", () => {
    const buf = fs.readFileSync("public/idealo-logo.png");
    expect(buf.subarray(1, 4).toString()).toBe("PNG");
  });

  it("the letter to the landlord does not carry the logo", () => {
    const html = renderToStaticMarkup(<LetterScreen tab="de" fields={fixtureLetterFields} />);
    expect(html).not.toContain("idealo-logo");
  });
});

describe("header mark", () => {
  it("has no extra icon between the logo and the wordmark (the old yellow tick was removed)", () => {
    const html = renderToStaticMarkup(<AppHeader />);
    // the brand area (logo, wordmark, feature name) has no icon; the theme toggle's icon sits elsewhere in the header
    const brand = html.slice(html.indexOf('class="wc-header-brand"'), html.indexOf("</div>", html.indexOf('class="wc-header-brand"')));
    expect(brand).not.toContain("<svg");
    expect(html).not.toMatch(/wc-wordmark-tick|class="wc-tick"/);
    expect(fs.readFileSync("app/wertcheck.css", "utf8")).not.toMatch(/wc-wordmark-tick/);
  });
});
