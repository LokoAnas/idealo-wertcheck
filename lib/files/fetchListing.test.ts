import { describe, expect, it } from "vitest";
import { assertPublicHttpUrl, fetchListing, htmlToText, isPrivateAddress, BLOCKED_MESSAGE } from "./fetchListing";

describe("URL guard", () => {
  it.each(["127.0.0.1", "10.1.2.3", "192.168.0.5", "172.16.0.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1"])(
    "%s is private",
    (ip) => expect(isPrivateAddress(ip)).toBe(true),
  );
  it.each(["8.8.8.8", "93.184.216.34", "172.32.0.1"])("%s is public", (ip) => expect(isPrivateAddress(ip)).toBe(false));

  it("rejects non-http schemes, localhost names and private IP literals", async () => {
    for (const u of ["file:///etc/passwd", "ftp://x.test/a", "http://localhost:3000", "http://foo.localhost/", "http://printer.local/", "http://127.0.0.1:6274/callback", "http://[::1]/", "not a url"]) {
      await expect(assertPublicHttpUrl(u)).rejects.toThrow();
    }
  });

  it("fetchListing never throws; blocked hosts return the paste-instead message", async () => {
    expect(await fetchListing("http://127.0.0.1:1/")).toEqual({ ok: false, message: BLOCKED_MESSAGE });
  });
});

describe("htmlToText", () => {
  it("drops scripts and styles, keeps visible text and decodes entities", () => {
    const t = htmlToText("<html><head><title>x</title></head><body><script>alert(1)</script><style>p{}</style><h1>2-Zimmer &amp; Balkon</h1><p>Miete 1.250&nbsp;€<br>Möbliert</p></body></html>");
    expect(t).toContain("2-Zimmer & Balkon");
    expect(t).toContain("Miete 1.250 €");
    expect(t).not.toContain("alert");
    expect(t).not.toContain("p{}");
  });
});
