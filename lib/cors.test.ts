import { describe, expect, it } from "vitest";
import { allowedExtensionOrigin, corsHeaders } from "./cors";

describe("CORS for the extension (EXTENSION_SPEC §5.2)", () => {
  it("development: any chrome-extension:// origin", () => {
    expect(allowedExtensionOrigin("chrome-extension://abc", undefined)).toBe("chrome-extension://abc");
  });
  it("with EXTENSION_ORIGIN: only that one", () => {
    expect(allowedExtensionOrigin("chrome-extension://abc", "chrome-extension://abc")).toBe("chrome-extension://abc");
    expect(allowedExtensionOrigin("chrome-extension://other", "chrome-extension://abc")).toBeNull();
  });
  it("never websites, never no origin", () => {
    expect(allowedExtensionOrigin("https://www.immobilienscout24.de", undefined)).toBeNull();
    expect(allowedExtensionOrigin("http://evil.test", undefined)).toBeNull();
    expect(allowedExtensionOrigin(null, undefined)).toBeNull();
  });
  it("headers: echo the origin, no wildcard; nothing for others", () => {
    const h = corsHeaders("chrome-extension://abc");
    expect(h["Access-Control-Allow-Origin"]).toBe("chrome-extension://abc");
    expect(h["Access-Control-Allow-Headers"]).toBe("content-type");
    expect(corsHeaders("https://x.test")).toEqual({});
  });
});
