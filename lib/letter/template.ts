import { deDatePlusDays, isoToDe } from "../format";
import type { LeaseFacts } from "../types";

// Information request letter (SPEC §6.8): German to send, English to understand.
// Generated from a template, no LLM. Personal fields are typed by the user in the browser and
// never leave it. The English text is a translation for understanding, not a second legal text.

export type Lang = "de" | "en";

export type LetterFields = {
  landlordName: string;
  /** Typed signature, shown in a handwriting style above the printed name. */
  signature: string;
  flatAddress: string;
  leaseStart: string; // DD.MM.YYYY
  deadline: string; // DD.MM.YYYY
  tenantName: string;
};

/** Fields that identify people. Never persisted, never sent anywhere. */
export const PERSONAL_FIELDS: (keyof LetterFields)[] = ["landlordName", "flatAddress", "tenantName", "signature"];

export type Segment = string | { field: keyof LetterFields; placeholder: string; label: string };
export type Block =
  | { kind: "subject"; segments: Segment[] }
  /** Room to sign: a line with the typed signature in handwriting style above it. */
  | { kind: "signature"; placeholder: string }
  | { kind: "p"; segments: Segment[]; tight?: boolean; last?: boolean }
  | { kind: "list"; items: string[] };

const f = (field: keyof LetterFields, placeholder: string, label: string): Segment => ({ field, placeholder, label });

export function letterBlocks(lang: Lang): Block[] {
  if (lang === "de") {
    return [
      { kind: "subject", segments: ["Betreff: Auskunftsverlangen gemäß § 556g Abs. 3 BGB – Möblierungszuschlag"] },
      { kind: "p", segments: ["Sehr geehrte/r ", f("landlordName", "Name Vermieter/in", "Landlord name"), ","] },
      {
        kind: "p",
        segments: [
          "für das Mietverhältnis über die Wohnung ",
          f("flatAddress", "Straße, PLZ Ort", "Flat address"),
          " (Mietbeginn: ",
          f("leaseStart", "TT.MM.JJJJ", "Lease start"),
          ") bitte ich Sie gemäß § 556g Abs. 3 BGB um Auskunft über die Tatsachen, die für die Zulässigkeit der vereinbarten Miete maßgeblich sind, insbesondere über:",
        ],
      },
      {
        kind: "list",
        items: [
          "die Höhe des in der Miete enthaltenen Möblierungszuschlags und dessen Berechnung,",
          "die Anschaffungskosten und den Anschaffungszeitpunkt der mitvermieteten Einrichtungsgegenstände,",
          "die Höhe der Nettokaltmiete ohne Möblierung.",
        ],
      },
      { kind: "p", segments: ["Bitte übermitteln Sie mir die Angaben bis zum ", f("deadline", "TT.MM.JJJJ", "Deadline"), " in Textform."] },
      { kind: "p", tight: true, segments: ["Mit freundlichen Grüßen"] },
      { kind: "signature", placeholder: "Hier unterschreiben" },
      { kind: "p", last: true, segments: [f("tenantName", "Ihr Name", "Your name")] },
    ];
  }
  return [
    { kind: "subject", segments: ["Subject: Request for information under § 556g (3) German Civil Code (BGB) – furniture surcharge"] },
    { kind: "p", segments: ["Dear ", f("landlordName", "landlord’s name", "Landlord name"), ","] },
    {
      kind: "p",
      segments: [
        "Regarding the tenancy for the flat at ",
        f("flatAddress", "street, postcode, city", "Flat address"),
        " (start of tenancy: ",
        f("leaseStart", "DD.MM.YYYY", "Lease start"),
        "), I ask you under § 556g (3) BGB to provide information on the facts that determine whether the agreed rent is permissible, in particular:",
      ],
    },
    {
      kind: "list",
      items: [
        "the amount of the furniture surcharge included in the rent and how it was calculated,",
        "the purchase cost and purchase date of the furnishings let with the flat,",
        "the amount of the net cold rent without furnishing.",
      ],
    },
    { kind: "p", segments: ["Please send me this information in text form by ", f("deadline", "DD.MM.YYYY", "Deadline"), "."] },
    { kind: "p", tight: true, segments: ["Kind regards"] },
    { kind: "signature", placeholder: "sign here" },
    { kind: "p", last: true, segments: [f("tenantName", "your name", "Your name")] },
  ];
}

/** "Ask before you sign" (EXTENSION_SPEC §4.6): a polite message, not a legal demand. Only the name is a field. */
export function messageBlocks(lang: Lang): Block[] {
  if (lang === "de") {
    return [
      { kind: "p", segments: ["Guten Tag,"] },
      {
        kind: "p",
        segments: [
          "vielen Dank für Ihr Angebot. Bevor ich mich entscheide, hätte ich eine Frage zur Möblierung: Wie hoch ist der in der Miete enthaltene Möblierungszuschlag, und wie wurde er berechnet? Eine kurze Aufstellung der mitvermieteten Einrichtungsgegenstände mit Anschaffungsjahr würde mir sehr helfen.",
        ],
      },
      { kind: "p", tight: true, segments: ["Mit freundlichen Grüßen"] },
      { kind: "p", last: true, segments: [f("tenantName", "Ihr Name", "Your name")] },
    ];
  }
  return [
    { kind: "p", segments: ["Hello,"] },
    {
      kind: "p",
      segments: [
        "thank you for your offer. Before I decide, I have a question about the furnishing: how high is the furniture surcharge included in the rent, and how was it calculated? A short list of the furnishings included, with year of purchase, would help me a lot.",
      ],
    },
    { kind: "p", tight: true, segments: ["Kind regards"] },
    { kind: "p", last: true, segments: [f("tenantName", "your name", "Your name")] },
  ];
}

export type LetterKind = "letter" | "message";
export const blocksFor = (kind: LetterKind, lang: Lang): Block[] => (kind === "message" ? messageBlocks(lang) : letterBlocks(lang));

/** Plain text for "Copy message". */
export function messageText(lang: Lang, fields: LetterFields): string {
  return letterText(lang, fields, "message");
}

/** Plain text for "Copy letter". Empty fields show their placeholder in [brackets]. */
export function letterText(lang: Lang, fields: LetterFields, kind: LetterKind = "letter"): string {
  const seg = (s: Segment) => (typeof s === "string" ? s : fields[s.field].trim() || `[${s.placeholder}]`);
  const out: string[] = [];
  for (const b of blocksFor(kind, lang)) {
    if (b.kind === "list") out.push(b.items.map((t, i) => `${i + 1}. ${t}`).join("\n"));
    // The signature itself is a picture of handwriting: plain text keeps room above the name instead.
    else if (b.kind === "signature") out.push("");
    else out.push(b.segments.map(seg).join(""));
  }
  // "Mit freundlichen Grüßen", room to sign and the name belong together
  const joined = out.join("\n\n");
  return kind === "message" ? joined.replace(/(Grüßen|regards)\n\n/, "$1\n") : joined.replace(/(Grüßen|regards)\n\n\n\n/, "$1\n\n\n");
}

export function defaultLetterFields(lease?: Pick<LeaseFacts, "leaseStart">, today: Date = new Date()): LetterFields {
  return {
    landlordName: "",
    signature: "",
    flatAddress: "",
    leaseStart: isoToDe(lease?.leaseStart),
    deadline: deDatePlusDays(28, today),
    tenantName: "",
  };
}
