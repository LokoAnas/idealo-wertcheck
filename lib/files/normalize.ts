import { randomUUID } from "node:crypto";
import convertHeic from "heic-convert";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import type { InputFile } from "../types";

// Upload normalization (SPEC §6.1). One file in, one InputFile out, or a FileRejectError
// whose message names the reason in plain words.

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_TEXT_CHARS = 50_000;
export const MAX_PDF_PAGES = 30;
const MAX_IMAGE_EDGE = 1568;

export class FileRejectError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "FileRejectError";
  }
}

type Kind = "image" | "heic" | "pdf" | "docx" | "text" | "video" | "archive" | "unknown";

const ext = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

export function classify(name: string, mime: string, head: Buffer): Kind {
  const e = ext(name);
  const m = mime.toLowerCase();
  if (m.startsWith("video/") || ["mov", "mp4", "m4v", "avi", "mkv", "webm", "wmv"].includes(e)) return "video";
  if (["zip", "rar", "7z", "tar", "gz", "tgz"].includes(e) || /zip|rar|7z|tar|gzip/.test(m) && e !== "docx") return "archive";
  if (["heic", "heif"].includes(e) || /image\/hei[cf]/.test(m)) return "heic";
  if (["jpg", "jpeg", "png", "webp", "gif"].includes(e) || /^image\/(jpeg|png|webp|gif)$/.test(m)) return "image";
  if (e === "pdf" || m === "application/pdf" || head.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (e === "docx" || m.includes("wordprocessingml")) return "docx";
  if (["txt", "md", "markdown"].includes(e) || m === "text/plain" || m === "text/markdown") return "text";
  return "unknown";
}

async function normalizeImage(buf: Buffer): Promise<Buffer> {
  // rotate() applies EXIF orientation. sharp drops all metadata (EXIF, GPS) unless asked to keep it.
  return sharp(buf, { failOn: "error" }) // GIF: first frame by default
    .rotate()
    .flatten({ background: "#ffffff" }) // transparent PNG → white, JPEG has no alpha
    .resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
}

async function normalizePdf(buf: Buffer): Promise<{ payload: Buffer; warnings: string[] }> {
  try {
    // load() throws EncryptedPDFError for password-protected files. Garbage after a valid
    // header may only fail later (getPageCount, copyPages), so the whole read sits in the try.
    const doc = await PDFDocument.load(buf);
    const pages = doc.getPageCount();
    if (pages <= MAX_PDF_PAGES) return { payload: buf, warnings: [] };

    const short = await PDFDocument.create();
    const copied = await short.copyPages(doc, Array.from({ length: MAX_PDF_PAGES }, (_, i) => i));
    copied.forEach((p) => short.addPage(p));
    return {
      payload: Buffer.from(await short.save()),
      warnings: [`Only the first ${MAX_PDF_PAGES} of ${pages} pages are read.`],
    };
  } catch (err) {
    if (err instanceof Error && /encrypt/i.test(err.name + err.message)) {
      throw new FileRejectError("This PDF is password-protected. Upload an unlocked copy or type the surcharge.");
    }
    throw new FileRejectError("This PDF looks damaged and can't be read. Upload another copy or type the surcharge.");
  }
}

async function docxToText(buf: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  try {
    return (await mammoth.extractRawText({ buffer: buf })).value;
  } catch {
    throw new FileRejectError("This Word file can't be read. Save it as .docx or paste the text instead.");
  }
}

export async function normalizeFile(name: string, mime: string, buf: Buffer): Promise<InputFile> {
  if (buf.length === 0) throw new FileRejectError("The file is empty.");
  if (buf.length > MAX_FILE_BYTES) throw new FileRejectError("The file is larger than the 20 MB limit.");

  const kind = classify(name, mime, buf.subarray(0, 8));
  const base = { id: randomUUID(), originalName: name, bytes: buf.length, warnings: [] as string[] };

  switch (kind) {
    case "video":
      throw new FileRejectError("Videos aren't supported. Upload photos or screenshots instead.");
    case "archive":
      throw new FileRejectError("Archives aren't supported. Upload the files inside it.");
    case "unknown": {
      const e = ext(name);
      throw new FileRejectError(
        `${e ? `.${e} files` : "This file type"} aren't supported. Use JPG, PNG, HEIC, PDF, DOCX or a text file.`,
      );
    }
    case "heic":
    case "image": {
      let source = buf;
      if (kind === "heic") {
        try {
          source = Buffer.from(await convertHeic({ buffer: buf, format: "JPEG", quality: 0.9 }));
        } catch {
          throw new FileRejectError("This HEIC photo can't be converted. Export it as JPEG and try again.");
        }
      }
      try {
        const out = await normalizeImage(source);
        return { ...base, kind: "image", mimeType: "image/jpeg", payload: out.toString("base64") };
      } catch {
        throw new FileRejectError("This image can't be read. It may be damaged or not a real image.");
      }
    }
    case "pdf": {
      const { payload, warnings } = await normalizePdf(buf);
      return { ...base, kind: "pdf", mimeType: "application/pdf", payload: payload.toString("base64"), warnings };
    }
    case "docx":
    case "text": {
      const text = (kind === "docx" ? await docxToText(buf) : buf.toString("utf8")).replace(/\u0000/g, "").trim();
      if (!text) throw new FileRejectError("No text found in this file. Type the details instead.");
      if (text.length > MAX_TEXT_CHARS) {
        throw new FileRejectError(`The text is longer than ${MAX_TEXT_CHARS.toLocaleString("en")} characters.`);
      }
      return { ...base, kind, mimeType: kind === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/plain", payload: text };
    }
  }
}
