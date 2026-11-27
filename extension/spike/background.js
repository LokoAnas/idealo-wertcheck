// Service worker (spike). Proves: (b) fetch a listing image + POST to localhost:3000,
// (c) the side panel opens from a button click that was relayed from the content script.
const SERVER = "http://localhost:3000";

async function report(kind, data = {}) {
  try {
    const res = await fetch(`${SERVER}/api/spike`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, ...data }),
    });
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => null) };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

const withTimeout = (ms) => AbortSignal.timeout(ms);
const toBase64 = (buf) => {
  let s = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

async function sha1(buf) {
  const d = await crypto.subtle.digest("SHA-1", buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// (b) fetch one image as the user's browser, then POST it to the local server
async function imageRoundTrip(imageUrl) {
  const out = { imageUrl };
  const t0 = Date.now();
  try {
    const res = await fetch(imageUrl, { signal: withTimeout(10_000), credentials: "omit" });
    out.fetchStatus = res.status;
    out.contentType = res.headers.get("content-type");
    const buf = await res.arrayBuffer();
    out.bytes = buf.byteLength;
    out.fetchMs = Date.now() - t0;
    out.sha1Sent = await sha1(buf);
    if (!res.ok) return out;
    const post = await report("post-test", {
      imageUrl,
      image: { mimeType: out.contentType, base64: toBase64(buf) },
    });
    out.post = { ok: post.ok, status: post.status, error: post.error, integrity: post.json?.integrity };
    out.integrityMatches = post.json?.integrity?.sha1 === out.sha1Sent;
  } catch (e) {
    out.error = String(e);
  }
  return out;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  if (msg.type === "spike-click") {
    // (c) MUST be called synchronously inside the message handler, before any await: the side panel
    // API only opens for a user gesture, and an await can lose it.
    const opened = chrome.sidePanel.open({ tabId }).then(
      () => ({ ok: true }),
      (e) => ({ ok: false, error: String(e) }),
    );

    (async () => {
      const sidePanel = await opened;
      await report("sidepanel-open", { trigger: "content-script-button", swVersion: chrome.runtime.getManifest().version, tabId, clickId: msg.clickId, instance: msg.instance, ...sidePanel });
      const image = msg.imageUrl ? await imageRoundTrip(msg.imageUrl) : { skipped: "no image found on the page" };
      await report("image-roundtrip", { clickId: msg.clickId, instance: msg.instance, ...image });
      sendResponse({ sidePanel, image });
    })();
    return true; // async response
  }

  if (msg.type === "page-scan") {
    void report("page-scan", { tabId, ...msg.data });
    return false;
  }
  if (msg.type === "click-seen") {
    void report("click-seen", { tabId, swVersion: chrome.runtime.getManifest().version, ...msg.data });
    return false;
  }
  if (msg.type === "csp-violation" || msg.type === "iframe-result") {
    void report(msg.type, { tabId, ...msg.data });
    return false;
  }
  return false;
});

// (c) second gesture path: the toolbar icon
chrome.action.onClicked.addListener((tab) => {
  const opened = chrome.sidePanel.open({ tabId: tab.id }).then(
    () => ({ ok: true }),
    (e) => ({ ok: false, error: String(e) }),
  );
  opened.then((r) => report("sidepanel-open", { trigger: "toolbar-icon", tabId: tab.id, url: tab.url, ...r }));
});

chrome.runtime.onInstalled.addListener(() => report("extension-installed", { version: chrome.runtime.getManifest().version }));
