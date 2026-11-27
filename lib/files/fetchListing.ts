import dns from "node:dns/promises";
import net from "node:net";
import { MAX_TEXT_CHARS } from "./normalize";

// Best-effort listing fetch (SPEC §6.1): 8 s timeout, normal browser UA, one request
// (plus at most one validated redirect). Many portals block bots; never retry repeatedly.

export const BLOCKED_MESSAGE =
  "This site blocked automatic reading. Paste the listing text or upload screenshots instead.";

const TIMEOUT_MS = 8000;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) // CGNAT
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

/** The app runs on a laptop: don't let a pasted URL reach local services. */
export async function assertPublicHttpUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("invalid_url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("invalid_url");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("blocked_host");
  }
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("blocked_host");
  return url;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export type ListingResult = { ok: true; text: string; host: string } | { ok: false; message: string };

export async function fetchListing(rawUrl: string): Promise<ListingResult> {
  try {
    let url = await assertPublicHttpUrl(rawUrl);
    const get = (u: URL) =>
      fetch(u, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "de,en;q=0.8" },
      });

    let res = await get(url);
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return { ok: false, message: BLOCKED_MESSAGE };
      url = await assertPublicHttpUrl(new URL(loc, url).toString());
      res = await get(url);
    }
    if (!res.ok) return { ok: false, message: BLOCKED_MESSAGE };

    const text = htmlToText(await res.text()).slice(0, MAX_TEXT_CHARS);
    // Too little text usually means a JS-rendered page or a bot-check page.
    if (text.length < 200) return { ok: false, message: BLOCKED_MESSAGE };
    return { ok: true, text, host: url.hostname };
  } catch {
    return { ok: false, message: BLOCKED_MESSAGE };
  }
}
