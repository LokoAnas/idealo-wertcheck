// Phrase lists and scanners shared by the browser extension (content script) and the server.
// Dependency-free on purpose: the extension bundles this file as it is, so both sides always agree.
// EXTENSION_SPEC §4.5 (staging), §5.3 (temporary use, student housing), §4.1 (furnished).

/** Virtually staged photos: AI-edited or rendered furniture (EXTENSION_SPEC §4.5). */
export const STAGING_PHRASES = [
  "künstlicher Intelligenz bearbeitet",
  "mit KI bearbeitet",
  "KI-bearbeitet",
  "KI generiert",
  "virtuell möbliert",
  "virtuelles Home Staging",
  "Home Staging",
  "virtual staging",
  "virtually staged",
  "Visualisierung",
  "Beispielbild",
  "Symbolbild",
  "Musterbild",
  "rendering",
] as const;

/** Temporary-use lettings (EXTENSION_SPEC §5.3). "unbefristet" (open-ended) must NOT match "befristet". */
export const TEMPORARY_USE_PHRASES = [
  "auf Zeit",
  "Wohnen auf Zeit",
  "befristet",
  "vorübergehend",
  "Zwischenmiete",
  "Semester",
  "Praktikum",
  "Studium",
  "Studentenwohnheim",
  "Studentenapartment",
  "akademisches Jahr",
  "temporary",
  "short-term",
] as const;

/** The student-housing subset: these also get the "student residences can be exempt" note. */
export const STUDENT_PHRASES = ["Semester", "Praktikum", "Studium", "Studentenwohnheim", "Studentenapartment", "akademisches Jahr"] as const;

/** A listing counts as furnished if the text says so (EXTENSION_SPEC §4.1). */
export const FURNISHED_PHRASES = ["möbliert", "Möblierung", "Möblierungszuschlag", "furnished"] as const;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Case-insensitive; "befristet" doesn't match inside "unbefristet". */
function matcher(phrase: string): RegExp {
  const lead = /^befristet$/i.test(phrase) ? "(?<!un)" : "";
  return new RegExp(lead + escape(phrase), "i");
}

/** Which of the phrases occur in the text, in list order, without duplicates. */
export function findPhrases(text: string, phrases: readonly string[]): string[] {
  return phrases.filter((p) => matcher(p).test(text));
}

export const hasFurnishedWords = (text: string) => findPhrases(text, FURNISHED_PHRASES).length > 0;
export const findStagingHints = (text: string) => findPhrases(text, STAGING_PHRASES);
export const findTemporaryUseHints = (text: string) => findPhrases(text, TEMPORARY_USE_PHRASES);
export const hasStudentWords = (hints: readonly string[]) =>
  hints.some((h) => STUDENT_PHRASES.some((s) => s.toLowerCase() === h.toLowerCase()));
