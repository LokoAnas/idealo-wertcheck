import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "./i18n";
import { LeaseFactsForm } from "./LeaseFactsForm";
import { LetterScreen } from "./LetterScreen";
import { ReportScreen } from "./ReportScreen";
import { SurchargeBar } from "./SurchargeBar";
import { fixtureLetterFields, fixtureReports, fixtureResult, fixtureReview } from "./fixtures";
import { reportView } from "@/lib/view/report";
import type { Locale } from "./types";

const r = (node: React.ReactNode, locale: Locale = "en") => renderToStaticMarkup(<I18nProvider locale={locale}>{node}</I18nProvider>);
const txt = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const form = fixtureReview.lease;

describe("'Have you signed the lease yet?' in LeaseFactsForm", () => {
  it("is part of the shared form, with Yes / Not yet", () => {
    const t = txt(r(<LeaseFactsForm values={form} />));
    expect(t).toContain("Have you signed the lease yet?");
    expect(t).toContain("Not yet");
    expect(txt(r(<LeaseFactsForm values={form} />, "de"))).toContain("Haben Sie den Mietvertrag schon unterschrieben?");
  });
  it("reflects the answer", () => {
    expect(r(<LeaseFactsForm values={{ ...form, signed: "yes" }} />)).toMatch(/name="wc-signed"[^>]*checked=""[^>]*\/>Yes/);
  });
});

describe("primary action: ask before signing, or the formal letter", () => {
  const withSigned = (signed: "" | "yes" | "no", variant: "cannot_compare" | "far_above") =>
    r(<ReportScreen view={{ ...fixtureReports[variant], signed, primaryAction: signed === "yes" ? "letter" : "message" }} scenario="new" onOtherAction={() => {}} />);

  it("no surcharge, not signed (or unanswered): the message is primary, with a link to the formal letter", () => {
    for (const s of ["", "no"] as const) {
      const t = txt(withSigned(s, "cannot_compare"));
      expect(t).toContain("Write the message");
      expect(t).toContain("Ask before you sign");
      expect(t).toContain("Already signed? Write the formal letter.");
      expect(t).not.toMatch(/Write the letter/);
    }
  });

  it("signed: the formal letter is primary, with a link back to the message", () => {
    const t = txt(withSigned("yes", "far_above"));
    expect(t).toContain("Write the letter");
    expect(t).toContain("Not signed yet? Write the message instead.");
  });

  it("view model: primaryAction follows the answer", () => {
    const rb = { rentPerSqm: "", size: "" };
    expect(reportView(fixtureResult, rb).primaryAction).toBe("message");
    expect(reportView(fixtureResult, rb, { signed: "no" }).primaryAction).toBe("message");
    expect(reportView(fixtureResult, rb, { signed: "yes" }).primaryAction).toBe("letter");
  });

  it("without a surcharge the headline is the fair share, with the 3-year figure and the prompt", () => {
    const t = txt(withSigned("", "cannot_compare"));
    expect(t).toContain("Fair furniture share for this flat: up to €36 a month.");
    expect(t).toContain("€25 a month if the furniture is about 3 years old.");
    expect(txt(r(<ReportScreen view={fixtureReports.cannot_compare} scenario="new" leaseBar={{ values: form, onChange: () => {} }} />))).toContain("Know the furniture surcharge? Enter it from the landlord’s answer or your lease.");
  });
});

describe("SurchargeBar", () => {
  it("open with a prompt when no surcharge is known", () => {
    const h = r(<SurchargeBar amount={null} values={form} />);
    expect(h).toMatch(/<details class="wc-surcharge-bar" open=""/);
    expect(txt(h)).toContain("Furniture surcharge: not entered yet · Enter it");
    expect(h).toContain("wc-facts"); // the website's LeaseFactsForm, not a copy
  });
  it("one collapsed line once filled", () => {
    const h = r(<SurchargeBar amount={380} values={form} />);
    expect(h).not.toMatch(/<details class="wc-surcharge-bar" open/);
    expect(txt(h)).toContain("Surcharge: €380 a month · Edit");
    expect(txt(r(<SurchargeBar amount={380} values={form} />, "de"))).toContain("Zuschlag: 380 € im Monat · Bearbeiten");
  });
  it("shows on the report when asked, hidden otherwise", () => {
    expect(r(<ReportScreen view={fixtureReports.far_above} scenario="new" leaseBar={{ values: form, onChange: () => {} }} />)).toContain("wc-surcharge-bar");
    expect(r(<ReportScreen view={fixtureReports.far_above} scenario="new" />)).not.toContain("wc-surcharge-bar");
  });
});

describe("LetterScreen: message and letter", () => {
  const screen = (kind: "message" | "letter", tab: "de" | "en" = "de", ui: Locale = "en") =>
    r(<LetterScreen tab={tab} kind={kind} fields={{ ...fixtureLetterFields, signature: "" }} onKind={() => {}} onField={() => {}} />, ui);

  it("the message screen: its own headline, Copy message, the hint, no signature line, no formal Next steps", () => {
    const h = screen("message");
    const t = txt(h);
    expect(t).toContain("Ask before you sign.");
    expect(t).toContain("Copy message");
    expect(t).toContain("Before signing, landlords don’t have to answer, but many will. Ask for the surcharge to be stated separately in the lease.");
    expect(t).toContain("Guten Tag,");
    expect(h).not.toContain("wc-sign-input");
    expect(t).not.toContain("Auskunftsverlangen");
    expect(t).not.toContain("Keep a copy of the letter");
  });

  it("the letter screen keeps everything it had", () => {
    const t = txt(screen("letter"));
    expect(t).toContain("Ask how the surcharge was calculated.");
    expect(t).toContain("Copy letter");
    expect(t).toContain("Auskunftsverlangen gemäß § 556g Abs. 3 BGB");
  });

  it("switch between 'Before signing' and 'After signing'; English tab for understanding", () => {
    const t = txt(screen("message"));
    expect(t).toContain("Before signing");
    expect(t).toContain("After signing: formal letter");
    expect(txt(screen("message", "en"))).toContain("thank you for your offer");
  });

  it("German UI", () => {
    const t = txt(screen("message", "de", "de"));
    expect(t).toContain("Fragen Sie vor der Unterschrift nach.");
    expect(t).toContain("Nachricht kopieren");
    expect(t).toContain("Vor der Unterschrift müssen Vermieter nicht antworten");
  });
});
