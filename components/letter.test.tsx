import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "./i18n";
import { LetterScreen } from "./LetterScreen";
import { LetterView } from "./LetterView";
import { fixtureLetterFields } from "./fixtures";
import type { Lang } from "@/lib/letter/template";

const view = (lang: Lang, fields = fixtureLetterFields) => renderToStaticMarkup(<LetterView lang={lang} fields={fields} />);
const screen = (fields = fixtureLetterFields, ui: "en" | "de" = "de", tab: Lang = "de") =>
  renderToStaticMarkup(<I18nProvider locale={ui}><LetterScreen tab={tab} fields={fields} onField={() => {}} /></I18nProvider>);

describe("signature line", () => {
  it("shows the typed signature in an input styled as handwriting, between the closing and the printed name", () => {
    const html = view("de");
    expect(html).toContain('class="wc-sign-input"');
    expect(html).toContain('value="Max Mustermann"');
    const closing = html.indexOf("Mit freundlichen Grüßen");
    const sign = html.indexOf("wc-sign-input");
    const name = html.indexOf('aria-label="Your name"') >= 0 ? html.indexOf('aria-label="Your name"') : html.lastIndexOf("wc-ph");
    expect(closing).toBeGreaterThan(-1);
    expect(sign).toBeGreaterThan(closing);
    expect(name).toBeGreaterThan(sign);
  });

  it("an empty signature shows a placeholder in the letter's language and stays editable in German", () => {
    const empty = { ...fixtureLetterFields, signature: "" };
    expect(view("de", empty)).toContain('placeholder="Hier unterschreiben"');
    expect(view("en", empty)).toContain('placeholder="sign here"');
    expect(view("de", empty)).not.toMatch(/wc-sign-input[^>]*readOnly/);
  });

  it("the English translation is read-only, like its other fields", () => {
    expect(view("en")).toMatch(/class="wc-sign-input"[^>]*readOnly=""/);
  });

  it("long names get a smaller pen so they stay on the line", () => {
    const size = (v: string) => Number(view("de", { ...fixtureLetterFields, signature: v }).match(/font-size:(\d+)px/)?.[1]);
    expect(size("Max")).toBe(42);
    expect(size("Maximilian Mustermann")).toBe(34);
    expect(size("Maximilian-Alexander von Mustermann-Schmidt")).toBe(28);
  });

  it("offers 'use my name' only when there is a name and no signature yet, on the German tab", () => {
    const withName = { ...fixtureLetterFields, signature: "" };
    expect(screen(withName)).toContain("Meinen Namen als Unterschrift verwenden");
    expect(screen({ ...withName, tenantName: "" })).not.toContain("Meinen Namen als Unterschrift verwenden");
    expect(screen(fixtureLetterFields)).not.toContain("Meinen Namen als Unterschrift verwenden"); // already signed
    expect(screen(withName, "de", "en")).not.toContain("Meinen Namen als Unterschrift verwenden");
    expect(screen(withName, "en")).toContain("Use my name as signature");
  });
});
