import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { classify, FileRejectError, MAX_FILE_BYTES, normalizeFile } from "./normalize";

const reject = async (name: string, mime: string, buf: Buffer) => {
  try {
    await normalizeFile(name, mime, buf);
  } catch (e) {
    expect(e).toBeInstanceOf(FileRejectError);
    return (e as Error).message;
  }
  throw new Error("expected rejection");
};

describe("images", () => {
  it("auto-rotates by EXIF, strips metadata (GPS), resizes the long edge to ≤1568, outputs JPEG", async () => {
    // 3000×2000 landscape with EXIF orientation 6 (rotate 90° CW) and an EXIF marker
    const src = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#cc3333" } })
      .jpeg()
      .withExif({ IFD0: { Copyright: "secret-gps-test" } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(src).metadata()).exif).toBeDefined();

    const f = await normalizeFile("room.jpg", "image/jpeg", src);
    expect(f.kind).toBe("image");
    expect(f.mimeType).toBe("image/jpeg");

    const out = Buffer.from(f.payload, "base64");
    const m = await sharp(out).metadata();
    expect(m.format).toBe("jpeg");
    expect(m.exif).toBeUndefined();
    expect(m.orientation ?? 1).toBe(1);
    // rotated: portrait now, long edge capped
    expect(m.height).toBe(1568);
    expect(m.width).toBeLessThan(m.height!);
    expect(out.includes(Buffer.from("secret-gps-test"))).toBe(false);
  });

  it("does not upscale small images; flattens transparent PNG", async () => {
    const png = await sharp({ create: { width: 100, height: 80, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const f = await normalizeFile("a.png", "image/png", png);
    const m = await sharp(Buffer.from(f.payload, "base64")).metadata();
    expect([m.width, m.height]).toEqual([100, 80]);
    expect(m.channels).toBe(3);
  });

  it("GIF → first frame JPEG", async () => {
    const gif = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#00f" } }).gif().toBuffer();
    expect((await normalizeFile("a.gif", "image/gif", gif)).mimeType).toBe("image/jpeg");
  });

  it("rejects a corrupt image and a corrupt HEIC with a clear reason", async () => {
    expect(await reject("x.jpg", "image/jpeg", Buffer.from("not an image at all"))).toMatch(/can't be read/);
    expect(await reject("x.heic", "image/heic", Buffer.from("not heic either"))).toMatch(/HEIC/);
  });
});

describe("PDF", () => {
  const makePdf = async (pages: number) => {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) d.addPage();
    return Buffer.from(await d.save());
  };

  it("passes a short PDF through unchanged", async () => {
    const buf = await makePdf(3);
    const f = await normalizeFile("lease.pdf", "application/pdf", buf);
    expect(f.kind).toBe("pdf");
    expect(f.payload).toBe(buf.toString("base64"));
    expect(f.warnings).toEqual([]);
  });

  it("keeps only the first 30 pages of a long PDF and warns", async () => {
    const f = await normalizeFile("lease.pdf", "application/pdf", await makePdf(35));
    const d = await PDFDocument.load(Buffer.from(f.payload, "base64"));
    expect(d.getPageCount()).toBe(30);
    expect(f.warnings[0]).toMatch(/first 30 of 35/);
  });

  it("rejects a password-protected PDF with the fix in the message", async () => {
    // pdf-lib can't encrypt, but it can write an /Encrypt entry into the trailer, which is
    // exactly what makes it (and the real world's readers) treat the file as protected.
    const d = await PDFDocument.create();
    d.addPage();
    d.context.trailerInfo.Encrypt = d.context.register(
      d.context.obj({ Filter: "Standard", V: 1, R: 2, O: "x", U: "x", P: -4 }),
    );
    const msg = await reject("locked.pdf", "application/pdf", Buffer.from(await d.save()));
    expect(msg).toMatch(/password-protected/);
  });

  it("rejects a damaged PDF", async () => {
    expect(await reject("x.pdf", "application/pdf", Buffer.from("%PDF-1.4 garbage"))).toMatch(/damaged/);
  });
});

describe("text and rejections", () => {
  it("reads text and markdown files", async () => {
    const f = await normalizeFile("list.txt", "text/plain", Buffer.from("  grey sofa, 2 chairs  "));
    expect(f).toMatchObject({ kind: "text", payload: "grey sofa, 2 chairs" });
    expect((await normalizeFile("list.md", "", Buffer.from("# sofa"))).kind).toBe("text");
  });

  it("rejects empty, oversized and over-long files", async () => {
    expect(await reject("a.txt", "text/plain", Buffer.alloc(0))).toMatch(/empty/);
    expect(await reject("a.jpg", "image/jpeg", Buffer.alloc(MAX_FILE_BYTES + 1))).toMatch(/20 MB/);
    expect(await reject("a.txt", "text/plain", Buffer.from("x".repeat(50_001)))).toMatch(/50,000/);
    expect(await reject("a.txt", "text/plain", Buffer.from("   \n "))).toMatch(/No text/);
  });

  it("names the reason for videos, archives and unknown types", async () => {
    expect(await reject("clip.mov", "video/quicktime", Buffer.from("x"))).toMatch(/Videos aren't supported/);
    expect(await reject("a.zip", "application/zip", Buffer.from("x"))).toMatch(/Archives/);
    expect(await reject("setup.exe", "application/octet-stream", Buffer.from("x"))).toMatch(/\.exe files aren't supported/);
  });

  it("classify: docx is not an archive; pdf by magic bytes", () => {
    expect(classify("a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.from(""))).toBe("docx");
    expect(classify("noext", "", Buffer.from("%PDF-1.7"))).toBe("pdf");
    expect(classify("IMG_1.HEIC", "", Buffer.from(""))).toBe("heic");
  });
});
