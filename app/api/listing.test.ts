import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/llm/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/client")>();
  return { ...actual, extractFindings: vi.fn(), mergeDuplicates: vi.fn(), pickComparables: vi.fn() };
});

import { EXAMPLE_ITEMS } from "@/lib/example";
import { extractFindings, mergeDuplicates, pickComparables } from "@/lib/llm/client";
import { toItem, toLeaseFacts } from "@/lib/llm/helpers";
import { _clearSessions, getSession } from "@/lib/session/store";
import type { PriceEvent } from "@/lib/events";
import { GET as listingGET, OPTIONS as listingOPTIONS, POST as listingPOST } from "./listing/route";
import { GET as stateGET, PUT as statePUT } from "./session/[id]/state/route";
import { POST as extractPOST } from "./extract/route";
import { POST as pricePOST } from "./price/route";
import type { ExtractResponse } from "./extract/route";

const EXT = "chrome-extension://abcdefghijklmnop";
let dir: string;
const prevMode = process.env.IDEALO_MODE;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wc-listing-"));
  process.env.SESSIONS_DIR = dir;
  process.env.IDEALO_MODE = "replay";
});
afterAll(() => {
  delete process.env.SESSIONS_DIR;
  prevMode === undefined ? delete process.env.IDEALO_MODE : (process.env.IDEALO_MODE = prevMode);
});
beforeEach(() => {
  _clearSessions();
  vi.mocked(extractFindings).mockReset();
  vi.mocked(mergeDuplicates).mockReset();
  vi.mocked(pickComparables).mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});

const jpeg = async () => (await sharp({ create: { width: 800, height: 600, channels: 3, background: "#996633" } }).jpeg().toBuffer()).toString("base64");
const payload = async (over: Record<string, unknown> = {}) => ({
  url: "https://www.immobilienscout24.de/expose/123",
  title: "Möblierte 1-Zimmer-Wohnung in Berlin",
  pageText: "Möblierte Wohnung in Berlin-Neukölln, 40 m², 1.250 € Kaltmiete.",
  imageUrls: ["https://pics.example/1.jpg"],
  source: "immobilienscout24",
  stagingHints: [],
  temporaryUseHints: [],
  extractedAt: "2026-11-27T12:00:00Z",
  images: [{ mimeType: "image/jpeg", base64: await jpeg() }],
  ...over,
});
const post = (body: unknown, origin: string | null = EXT) =>
  listingPOST(new Request("http://localhost/api/listing", { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body: JSON.stringify(body) }));
const json = (url: string, body: unknown, method = "POST") => new Request(`http://localhost${url}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("POST /api/listing", () => {
  it("creates a persistent session with the page text and the normalized photos", async () => {
    const res = await post(await payload());
    const body = (await res.json()) as { sessionId: string; photos: number; photoErrors: string[] };
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ photos: 1, photoErrors: [] });

    const s = getSession(body.sessionId)!;
    expect(s.persistent).toBe(true);
    expect(s.files.map((f) => f.kind)).toEqual(["text", "image"]);
    expect(s.files[0]).toMatchObject({ id: "listing" });
    expect(s.files[0].payload).toContain("Möblierte 1-Zimmer-Wohnung in Berlin");
    expect(s.files[1].mimeType).toBe("image/jpeg");
    expect(s.listing).toMatchObject({ url: "https://www.immobilienscout24.de/expose/123", source: "immobilienscout24" });
    expect(fs.existsSync(path.join(dir, `${body.sessionId}.json`))).toBe(true);
  });

  it("answers the extension's origin with CORS headers (and its preflight), and no other origin", async () => {
    const ok = await post(await payload(), EXT);
    expect(ok.headers.get("access-control-allow-origin")).toBe(EXT);
    const web = await post(await payload(), "https://www.immobilienscout24.de");
    expect(web.status).toBe(200); // the server doesn't refuse, the browser does: no allow-origin header
    expect(web.headers.get("access-control-allow-origin")).toBeNull();

    const pre = listingOPTIONS(new Request("http://localhost/api/listing", { method: "OPTIONS", headers: { origin: EXT } }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-methods")).toContain("POST");
    expect(pre.headers.get("access-control-allow-origin")).toBe(EXT);
  });

  it("scans the text itself for staging and temporary-use phrases (the server doesn't trust the page script)", async () => {
    const res = await post(await payload({ pageText: "Möbliert. Fotos mit KI bearbeitet. Befristet, ein Semester.", stagingHints: [], temporaryUseHints: [] }));
    const { sessionId } = (await res.json()) as { sessionId: string };
    const meta = getSession(sessionId)!.listing!;
    expect(meta.stagingHints).toContain("mit KI bearbeitet");
    expect(meta.temporaryUseHints).toEqual(expect.arrayContaining(["befristet", "Semester"]));
  });

  it("works with no photos (text only)", async () => {
    const res = await post(await payload({ images: [], imageUrls: [] }));
    expect(await res.json()).toMatchObject({ photos: 0 });
  });

  it("a bad photo is reported, the rest continue", async () => {
    const res = await post(await payload({ images: [{ mimeType: "image/jpeg", base64: Buffer.from("not an image").toString("base64") }, { mimeType: "image/jpeg", base64: await jpeg() }] }));
    const b = (await res.json()) as { photos: number; photoErrors: string[] };
    expect(b.photos).toBe(1);
    expect(b.photoErrors).toHaveLength(1);
  });

  it("validates: more than 8 images, text over 30,000 characters, wrong source, no JSON", async () => {
    const img = { mimeType: "image/jpeg", base64: "AAAA" };
    expect((await post(await payload({ images: Array(9).fill(img) }))).status).toBe(400);
    expect((await post(await payload({ pageText: "x".repeat(30_001) }))).status).toBe(400);
    expect((await post(await payload({ source: "immowelt" }))).status).toBe(400);
    expect((await post(await payload({ url: "not a url" }))).status).toBe(400);
    const bad = await listingPOST(new Request("http://localhost/api/listing", { method: "POST", body: "{nope" }));
    expect(bad.status).toBe(400);
    // errors carry CORS headers too, so the extension can read them
    expect((await post(await payload({ source: "x" }), EXT)).headers.get("access-control-allow-origin")).toBe(EXT);
  });

  it("GET ?session= tells the extension whether a listing session still exists", async () => {
    const { sessionId } = (await (await post(await payload())).json()) as { sessionId: string };
    const yes = await (await listingGET(new Request(`http://localhost/api/listing?session=${sessionId}`, { headers: { origin: EXT } }))).json();
    expect(yes).toMatchObject({ exists: true, title: "Möblierte 1-Zimmer-Wohnung in Berlin" });
    const no = await (await listingGET(new Request("http://localhost/api/listing?session=00000000-0000-0000-0000-000000000000"))).json();
    expect(no).toEqual({ exists: false });
  });
});

describe("session state (website and panel stay in sync)", () => {
  const ctxFor = (id: string) => ({ params: Promise.resolve({ id }) });
  it("saves and returns the flow state; unknown or malformed input is refused", async () => {
    const { sessionId } = (await (await post(await payload())).json()) as { sessionId: string };
    const put = await statePUT(json("/x", { step: 4, scenario: "best", leaseForm: { surcharge: "380", period: "month", totalRent: "1250", rentKind: "cold", size: "40", start: "", signed: "no" } }, "PUT"), ctxFor(sessionId));
    expect(put.status).toBe(200);
    const got = (await (await stateGET(new Request("http://localhost/x"), ctxFor(sessionId))).json()) as { state: { step: number; leaseForm: { signed: string } }; listing: { title: string }; persistent: boolean };
    expect(got.state).toMatchObject({ step: 4, leaseForm: { surcharge: "380", signed: "no" } });
    expect(got.listing.title).toContain("Möblierte");
    expect(got.persistent).toBe(true);

    expect((await statePUT(json("/x", { step: 9 }, "PUT"), ctxFor(sessionId))).status).toBe(400);
    expect((await statePUT(json("/x", { step: 2 }, "PUT"), ctxFor("00000000-0000-0000-0000-000000000000"))).status).toBe(404);
    expect((await stateGET(new Request("http://localhost/x"), ctxFor("00000000-0000-0000-0000-000000000000"))).status).toBe(404);
  });

  it("never stores letter fields: the schema has no place for them", async () => {
    const { sessionId } = (await (await post(await payload())).json()) as { sessionId: string };
    await statePUT(json("/x", { step: 5, letter: { tenantName: "Max Mustermann", signature: "Max" } }, "PUT"), ctxFor(sessionId));
    expect(JSON.stringify(getSession(sessionId)!.state)).not.toContain("Mustermann");
  });
});

describe("extraction and pricing for a listing session", () => {
  function llm(extra: { imageNotes?: unknown[]; items?: typeof EXAMPLE_ITEMS } = {}) {
    vi.mocked(extractFindings).mockResolvedValue({
      ...toLeaseFacts({ totalRentMonthly: 1250, rentKind: "cold", sizeSqm: 40, confidence: 0.9 }),
      items: extra.items ?? EXAMPLE_ITEMS,
      imageNotes: (extra.imageNotes ?? []) as never,
      warnings: [],
    } as never);
    vi.mocked(mergeDuplicates).mockImplementation(async (items) => ({ items: items.map((it, i) => toItem(it, `item_${String(i + 1).padStart(2, "0")}`)), warnings: [] }));
    vi.mocked(pickComparables).mockImplementation(async (reqs) => Object.fromEntries(reqs.map((r) => [r.item.id, { indices: [0], heuristic: false }])));
  }
  const extract = async (sessionId: string) => (await (await extractPOST(json("/api/extract", { sessionId }))).json()) as ExtractResponse;
  const newSession = async (over: Record<string, unknown> = {}) => ((await (await post(await payload(over))).json()) as { sessionId: string }).sessionId;

  it("returns the context, remembers it on the session and adds no notices for a plain listing", async () => {
    llm();
    const id = await newSession();
    const d = await extract(id);
    expect(d.context).toMatchObject({ furnished: true, stagingMode: "none", temporaryUse: false, inBerlin: "yes" });
    expect(d.items).toHaveLength(7);
    expect(getSession(id)!.context?.stagingMode).toBe("none");
  });

  it("staged photos + furnished text: only items from other sources count, with the notice", async () => {
    const staged = { ...EXAMPLE_ITEMS[0], evidence: [{ fileId: "photo-staged" }] }; // sofa only in the staged photo
    llm({ items: [staged, { ...EXAMPLE_ITEMS[1], evidence: [{ fileId: "listing" }] }], imageNotes: [{ fileId: "photo-staged", kind: "staged" }] });
    const id = await newSession({ stagingHints: ["Home Staging"] });
    const d = await extract(id);
    expect(d.items).toHaveLength(1);
    expect(d.context).toMatchObject({ stagingMode: "partial", stagedFileIds: ["photo-staged"] });
    expect(d.warnings).toContain("Some photos appear to be virtually staged. We only counted furniture from the other photos and the description.");
    expect(d.fileNotes).toEqual({ "photo-staged": "staged" });
  });

  it("staged and NOT described as furnished: the check is skipped (empty list, message)", async () => {
    llm();
    const id = await newSession({ title: "Helle Wohnung in Berlin", pageText: "Helle Wohnung in Berlin, leer.", stagingHints: ["Virtual Staging"] });
    const d = await extract(id);
    expect(d.skipped).toBe(true);
    expect(d.items).toEqual([]);
    expect(d.context?.stagingMode).toBe("skip");
    expect(d.warnings).toContain("These photos appear to be virtually staged. The furniture shown may not be included in the flat.");
  });

  it("temporary-use and student wording give the caveats, and /api/price adds them to the result", async () => {
    llm();
    const id = await newSession({ pageText: "Möbliert, Berlin. Studentenapartment, ein Semester, befristet." });
    const d = await extract(id);
    expect(d.context).toMatchObject({ temporaryUse: true, studentHousing: true });
    expect(d.warnings.some((w) => w.includes("temporary-use"))).toBe(true);

    const res = await pricePOST(json("/api/price", { sessionId: id, items: d.items, lease: d.lease, eligibility: { temporaryUse: "unknown" } }));
    const events = (await res.text()).split("\n\n").filter(Boolean).map((b) => JSON.parse(b.split("\n").find((l) => l.startsWith("data: "))!.slice(6)) as PriceEvent);
    const done = events.at(-1) as Extract<PriceEvent, { type: "done" }>;
    expect(done.result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("temporary-use"), "Student residences can be exempt from parts of rent regulation."]));
  });

  it("a plain website session has no listing logic at all", async () => {
    llm();
    const r = (await (await extractPOST(json("/api/extract", { pastedText: "Möbliert, Berlin" }))).json()) as ExtractResponse;
    expect(r.context).toBeUndefined();
  });
});
