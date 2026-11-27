import type { Locale } from "@/components/types";

// Messages that the engine and the API produce in English (caveats, warnings, price notes, upload
// rejections, API errors). The server stays language-neutral; the browser translates them here.
// Anything not listed falls back to the English original, so a new message is never lost.

type Entry = [en: string | RegExp, de: string | ((m: RegExpMatchArray) => string)];

const DE: Entry[] = [
  // required caveats (SPEC §2.5)
  ["The Berlin guideline is not legally binding. In a dispute, only a court decides.", "Der Berliner Richtwert ist nicht rechtsverbindlich. Im Streitfall entscheidet allein ein Gericht."],
  ["This is an estimate based on current replacement prices, not legal advice. A tenants' association (Mieterverein) or lawyer can check your case.", "Dies ist eine Schätzung auf Basis aktueller Wiederbeschaffungspreise, keine Rechtsberatung. Ein Mieterverein oder eine Rechtsanwältin bzw. ein Rechtsanwalt kann Ihren Fall prüfen."],
  ["A federal rent-law reform on furnished flats has been proposed. Check the current rules.", "Eine bundesweite Reform des Mietrechts für möblierte Wohnungen wurde vorgeschlagen. Prüfen Sie die aktuellen Regeln."],

  // eligibility warnings (SPEC §2.4)
  ["The 2% guideline is specific to Berlin. The valuation is shown for reference only.", "Der Richtwert von 2 % gilt speziell für Berlin. Die Bewertung dient nur als Orientierung."],
  ["The rent brake may not apply to genuine temporary-use lettings. The valuation still helps when comparing offers and negotiating. A tenants' association can check whether the lease is genuinely temporary.", "Die Mietpreisbremse gilt bei echter vorübergehender Nutzung möglicherweise nicht. Die Bewertung hilft trotzdem beim Vergleichen von Angeboten und beim Verhandeln. Ein Mieterverein kann prüfen, ob der Mietvertrag tatsächlich nur vorübergehend ist."],
  ["The rent brake may not apply to a furnished room inside the landlord's own flat. The valuation still helps when comparing offers and negotiating. A tenants' association can check your case.", "Die Mietpreisbremse gilt bei einem möblierten Zimmer in der Wohnung des Vermieters möglicherweise nicht. Die Bewertung hilft trotzdem beim Vergleichen von Angeboten und beim Verhandeln. Ein Mieterverein kann Ihren Fall prüfen."],
  ["New builds first used and rented after 1 October 2014 are exempt from the rent brake.", "Neubauten, die nach dem 1. Oktober 2014 erstmals genutzt und vermietet wurden, sind von der Mietpreisbremse ausgenommen."],
  ["A comprehensively modernised flat may be exempt from the rent brake.", "Eine umfassend modernisierte Wohnung kann von der Mietpreisbremse ausgenommen sein."],

  // computed warnings
  ["A few single pieces usually don't justify a furniture surcharge at all.", "Einzelne Möbelstücke rechtfertigen in der Regel keinen Möblierungszuschlag."],
  [/^(\d+) items? could not be priced and (?:is|are) not counted\.$/, (m) =>
    m[1] === "1" ? "1 Stück konnte nicht bewertet werden und wird nicht mitgezählt." : `${m[1]} Stücke konnten nicht bewertet werden und werden nicht mitgezählt.`],

  // listing notices (EXTENSION_SPEC §4.5, §5.3)
  ["These photos appear to be virtually staged. The furniture shown may not be included in the flat.", "Diese Fotos scheinen virtuell möbliert zu sein. Die gezeigten Möbel gehören möglicherweise nicht zur Wohnung."],
  ["Some photos appear to be virtually staged. We only counted furniture from the other photos and the description.", "Einige Fotos scheinen virtuell möbliert zu sein. Wir haben nur Möbel aus den anderen Fotos und der Beschreibung gezählt."],
  ["Student residences can be exempt from parts of rent regulation.", "Studentenwohnheime können von Teilen der Mietregulierung ausgenommen sein."],
  ["This session has expired. Check the listing again.", "Diese Sitzung ist abgelaufen. Prüfen Sie die Anzeige erneut."],
  ["No photos could be read; using the listing text only.", "Es konnten keine Fotos gelesen werden; es wird nur der Anzeigentext verwendet."],

  // price notes
  ["Check this price.", "Bitte prüfen Sie diesen Preis."],
  ["High price: please confirm it is right.", "Hoher Preis: Bitte bestätigen Sie, dass er stimmt."],
  ["Comparable products were chosen without an AI check.", "Die Vergleichsprodukte wurden ohne KI-Prüfung ausgewählt."],
  ["Saved idealo prices for a similar product.", "Gespeicherte idealo-Preise für ein ähnliches Produkt."],
  ["Estimate: idealo prices weren't available.", "Schätzung: idealo-Preise waren nicht verfügbar."],
  ["Estimate: no idealo match.", "Schätzung: kein idealo-Treffer."],
  ["Pricing failed. You can retry or enter a price.", "Die Bewertung ist fehlgeschlagen. Sie können es erneut versuchen oder einen Preis eintragen."],
  ["Couldn’t be priced, not counted.", "Konnte nicht bewertet werden, wird nicht mitgezählt."],

  // extraction
  [/^Part (\d+) of (\d+) could not be read\. Continuing with the rest\.$/, (m) => `Teil ${m[1]} von ${m[2]} konnte nicht gelesen werden. Wir machen mit dem Rest weiter.`],
  ["Possible duplicates — check the list.", "Möglicherweise doppelte Einträge: Bitte prüfen Sie die Liste."],
  ["The surcharge is given as a percentage. Enter the base rent or the surcharge in euros.", "Der Zuschlag ist als Prozentwert angegeben. Tragen Sie die Grundmiete oder den Zuschlag in Euro ein."],

  // uploads
  [/^Only the first (\d+) of (\d+) pages are read\.$/, (m) => `Nur die ersten ${m[1]} von ${m[2]} Seiten werden gelesen.`],
  [/^Limit is (\d+) files per session\.$/, (m) => `Pro Sitzung sind höchstens ${m[1]} Dateien erlaubt.`],
  ["The file is empty.", "Die Datei ist leer."],
  ["The file is larger than the 20 MB limit.", "Die Datei ist größer als das Limit von 20 MB."],
  ["Videos aren't supported. Upload photos or screenshots instead.", "Videos werden nicht unterstützt. Laden Sie stattdessen Fotos oder Screenshots hoch."],
  ["Archives aren't supported. Upload the files inside it.", "Archive werden nicht unterstützt. Laden Sie die enthaltenen Dateien hoch."],
  [/^(\.[a-z0-9]+ files|This file type) aren't supported\. Use JPG, PNG, HEIC, PDF, DOCX or a text file\.$/i, (m) =>
    `${m[1].startsWith(".") ? `${m[1].replace(" files", "")}-Dateien werden` : "Dieser Dateityp wird"} nicht unterstützt. Verwenden Sie JPG, PNG, HEIC, PDF, DOCX oder eine Textdatei.`],
  ["This HEIC photo can't be converted. Export it as JPEG and try again.", "Dieses HEIC-Foto kann nicht umgewandelt werden. Exportieren Sie es als JPEG und versuchen Sie es erneut."],
  ["This image can't be read. It may be damaged or not a real image.", "Dieses Bild kann nicht gelesen werden. Es ist möglicherweise beschädigt oder kein echtes Bild."],
  ["This PDF is password-protected. Upload an unlocked copy or type the surcharge.", "Dieses PDF ist passwortgeschützt. Laden Sie eine entsperrte Kopie hoch oder tippen Sie den Zuschlag ein."],
  ["This PDF looks damaged and can't be read. Upload another copy or type the surcharge.", "Dieses PDF scheint beschädigt zu sein und kann nicht gelesen werden. Laden Sie eine andere Kopie hoch oder tippen Sie den Zuschlag ein."],
  ["This Word file can't be read. Save it as .docx or paste the text instead.", "Diese Word-Datei kann nicht gelesen werden. Speichern Sie sie als .docx oder fügen Sie den Text stattdessen ein."],
  ["No text found in this file. Type the details instead.", "In dieser Datei wurde kein Text gefunden. Tippen Sie die Angaben stattdessen ein."],
  [/^The text is longer than ([\d,]+) characters\.$/, (m) => `Der Text ist länger als ${m[1].replace(/,/g, ".")} Zeichen.`],
  ["This file couldn't be processed.", "Diese Datei konnte nicht verarbeitet werden."],
  ["This site blocked automatic reading. Paste the listing text or upload screenshots instead.", "Diese Seite blockiert das automatische Lesen. Fügen Sie den Inseratstext ein oder laden Sie Screenshots hoch."],

  // API errors
  ["The request body must be JSON.", "Die Anfrage muss JSON enthalten."],
  ["The upload couldn't be read. Try again.", "Der Upload konnte nicht gelesen werden. Bitte versuchen Sie es erneut."],
  ["Choose at least one file.", "Wählen Sie mindestens eine Datei."],
  ["The AI key is missing. Add GEMINI_API_KEY to .env.local and restart.", "Der KI-Schlüssel fehlt. Tragen Sie GEMINI_API_KEY in .env.local ein und starten Sie neu."],
  ["No AI models are set. Run npm run llm:models, then restart.", "Es sind keine KI-Modelle eingestellt. Führen Sie npm run llm:models aus und starten Sie neu."],
  ["The AI service is busy (free-tier limit). Wait a minute, then try again.", "Der KI-Dienst ist ausgelastet (Limit der kostenlosen Stufe). Warten Sie eine Minute und versuchen Sie es dann erneut."],
  ["We couldn't read the files reliably. Try again, or type what's in the flat.", "Wir konnten die Dateien nicht zuverlässig lesen. Versuchen Sie es erneut oder tippen Sie ein, was in der Wohnung steht."],
  ["The AI service didn't respond. Try again in a moment.", "Der KI-Dienst hat nicht geantwortet. Bitte versuchen Sie es gleich noch einmal."],
  ["Your session expired. Upload your files again.", "Ihre Sitzung ist abgelaufen. Laden Sie Ihre Dateien erneut hoch."],
  ["Add photos, your lease, or type what's in the flat.", "Fügen Sie Fotos oder Ihren Mietvertrag hinzu, oder tippen Sie, was in der Wohnung steht."],
  [/^Pasted text is limited to ([\d,]+) characters\.$/, (m) => `Eingefügter Text ist auf ${m[1].replace(/,/g, ".")} Zeichen begrenzt.`],
  ["Something went wrong. Try again.", "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut."],
  ["The app server didn't respond. Check that it is still running, then try again.", "Der App-Server hat nicht geantwortet. Prüfen Sie, ob er noch läuft, und versuchen Sie es dann erneut."],
  ["Upload failed. Try again.", "Der Upload ist fehlgeschlagen. Bitte versuchen Sie es erneut."],
  ["Pricing couldn't start. Try again.", "Die Bewertung konnte nicht gestartet werden. Bitte versuchen Sie es erneut."],
  ["Pricing stopped unexpectedly. Try again.", "Die Bewertung wurde unerwartet beendet. Bitte versuchen Sie es erneut."],
  ["sessionId and fileId are required.", "sessionId und fileId sind erforderlich."],
  ["That file isn't in this session any more.", "Diese Datei gehört nicht mehr zu dieser Sitzung."],

  // health
  ["idealo not connected — run npm run idealo:login", "idealo nicht verbunden – bitte npm run idealo:login ausführen"],
  ["idealo session expired — run npm run idealo:login", "idealo-Sitzung abgelaufen – bitte npm run idealo:login ausführen"],
  [/^idealo didn't respond \((.*)\)$/, (m) => `idealo hat nicht geantwortet (${m[1]})`],
  ["idealo is refusing this account. Run npm run idealo:login", "idealo lehnt dieses Konto ab – bitte npm run idealo:login ausführen"],
  ["Run npm run idealo:login", "Bitte npm run idealo:login ausführen"],
];

function lookup(text: string): string | undefined {
  for (const [en, de] of DE) {
    if (typeof en === "string") {
      if (en === text) return de as string;
    } else {
      const m = text.match(en);
      if (m) return typeof de === "string" ? de : de(m);
    }
  }
  return undefined;
}

/** Translate an engine/API message. Unknown text is returned unchanged. */
export function translateDynamic(locale: Locale, text: string): string {
  if (locale === "en" || !text) return text;
  const whole = lookup(text);
  if (whole !== undefined) return whole;

  // Price notes are joined sentences ("Check this price. Saved idealo prices for …"): translate piecewise.
  const parts = text.split(/(?<=[.!?])\s+/);
  if (parts.length > 1) {
    const translated = parts.map(lookup);
    if (translated.every((p) => p !== undefined)) return translated.join(" ");
  }
  return text;
}

/** Test helper: English texts that have a German entry. */
export function hasGerman(text: string): boolean {
  return translateDynamic("de", text) !== text;
}
