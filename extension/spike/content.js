// Content script (spike). Proves: (a) a button can be injected on a real ImmoScout24 exposé,
// (c) the click reaches the service worker, (d) which iframe approach loads localhost:3000/panel.
(() => {
  const HOST = "wertcheck-spike-host";
  const instance = Math.random().toString(36).slice(2, 7); // which injected copy of this script
  if (document.getElementById(HOST)) return;

  const FURNISHED = /möbliert|möblierung|möblierungszuschlag|furnished/i;
  const send = (type, data) => chrome.runtime.sendMessage({ type, data }).catch(() => {});

  // ---- page scan -------------------------------------------------------------------------------
  const h1 = document.querySelector("h1");
  const text = document.body.innerText || "";
  const imgs = [...document.images].filter((i) => (i.naturalWidth || i.width) >= 300 && i.src.startsWith("http"));
  const hosts = [...new Set(imgs.map((i) => new URL(i.src).host))];

  function bestImageUrl() {
    // prefer the biggest srcset candidate of the first gallery-sized image
    const img = imgs[0];
    if (!img) return null;
    const cand = (img.srcset || "")
      .split(",")
      .map((s) => s.trim().split(/\s+/))
      .filter((p) => p[0])
      .map(([u, w]) => ({ u, w: parseInt(w) || 0 }))
      .sort((a, b) => b.w - a.w)[0];
    return cand?.u || img.currentSrc || img.src;
  }

  // ---- shadow-DOM button ---------------------------------------------------------------------
  const host = document.createElement("div");
  host.id = HOST;
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .wrap { font-family: Archivo, system-ui, sans-serif; margin: 12px 0; }
      button { font: inherit; font-weight: 600; cursor: pointer; background: #F5C400; color: #1D2733;
        border: 1.5px solid #1D2733; border-radius: 8px; padding: 10px 18px; min-height: 44px; }
      button:disabled { background: #C8CCC6; cursor: wait; }
      small { display: block; color: #5B6570; margin-top: 4px; font-size: 12px; }
      pre { margin: 8px 0 0; font-size: 11px; white-space: pre-wrap; max-width: 520px; color: #1D2733; }
    </style>
    <div class="wrap">
      <button id="go">Check furniture surcharge</button>
      <small>via idealo Wertcheck (spike)</small>
      <pre id="out"></pre>
    </div>`;
  const out = root.getElementById("out");
  const log = (line) => (out.textContent += line + "\n");

  const floating = !h1;
  if (h1) h1.insertAdjacentElement("afterend", host);
  else {
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#fff;padding:8px;border-radius:8px;box-shadow:0 2px 12px #0003";
    document.body.appendChild(host);
  }

  send("page-scan", {
    instance,
    url: location.origin + location.pathname,
    injected: true,
    placement: floating ? "floating (no h1)" : "after h1",
    h1: h1?.innerText?.slice(0, 80) ?? null,
    furnishedKeywordFound: FURNISHED.test(text),
    pageTextLength: text.length,
    galleryImageCount: imgs.length,
    imageHosts: hosts,
    cspMetaTag: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'),
  });

  // ---- (d) iframe approaches ---------------------------------------------------------------------
  const violations = [];
  document.addEventListener("securitypolicyviolation", (e) => {
    violations.push({ directive: e.violatedDirective, blocked: e.blockedURI });
    send("csp-violation", { directive: e.violatedDirective, blocked: e.blockedURI, effective: e.effectiveDirective });
  });

  function tryIframe(label, src) {
    return new Promise((resolve) => {
      const f = document.createElement("iframe");
      f.style.cssText = "position:fixed;right:0;bottom:0;width:360px;height:200px;border:2px solid #F5C400;z-index:2147483646;background:#fff";
      let done = false;
      const finish = (loaded, why) => {
        if (done) return;
        done = true;
        window.removeEventListener("message", onMsg);
        f.remove();
        const result = { approach: label, src, panelReportedLoad: loaded, why, cspViolations: violations.slice() };
        send("iframe-result", result);
        resolve(result);
      };
      const onMsg = (e) => {
        const d = e.data;
        if (d && (d.wcSpike === "panel-loaded" || d.wcSpike === "nested-panel-loaded")) finish(true, `message from ${e.origin}`);
      };
      window.addEventListener("message", onMsg);
      f.addEventListener("error", () => finish(false, "iframe error event"));
      setTimeout(() => finish(false, "no load message within 6 s"), 6000);
      f.src = src;
      document.body.appendChild(f);
    });
  }

  // ---- click -----------------------------------------------------------------------------------
  let clicks = 0;
  const btn = root.getElementById("go");
  btn.addEventListener("click", async (ev) => {
    send("click-seen", { instance, clickId: clicks + 1, isTrusted: ev.isTrusted, detail: ev.detail, x: Math.round(ev.clientX), y: Math.round(ev.clientY), pointerType: ev.pointerType, webdriver: navigator.webdriver, t: Date.now() });
    btn.disabled = true;
    out.textContent = "";
    log("click → service worker…");
    const imageUrl = bestImageUrl();
    log(`image candidate: ${imageUrl ? imageUrl.slice(0, 90) : "none found"}`);

    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: "spike-click", imageUrl, clickId: ++clicks, instance });
    } catch (e) {
      log("service worker unreachable: " + e);
    }
    if (res) {
      log(`(c) side panel open: ${res.sidePanel.ok ? "OPENED" : "FAILED: " + res.sidePanel.error}`);
      const im = res.image;
      if (im.skipped) log("(b) image: " + im.skipped);
      else
        log(
          `(b) image fetch ${im.fetchStatus ?? "ERR"} ${im.contentType ?? ""} ${im.bytes ?? 0} B in ${im.fetchMs ?? "?"} ms; ` +
            `POST localhost:3000 → ${im.post ? (im.post.ok ? "OK" : "FAIL " + (im.post.error || im.post.status)) : "n/a"}` +
            `${im.integrityMatches === true ? "; bytes verified" : ""}${im.error ? "; error: " + im.error : ""}`,
        );
    }

    log("(d) testing iframe approaches (6 s each)…");
    const A = await tryIframe("A: direct iframe to localhost", "http://localhost:3000/panel?via=content-direct");
    log(`  A direct localhost iframe: ${A.panelReportedLoad ? "LOADS" : "BLOCKED/NO LOAD (" + A.why + ")"}`);
    const B = await tryIframe("B: extension page → localhost", chrome.runtime.getURL("panel.html?via=content-extpage"));
    log(`  B extension page iframe → localhost: ${B.panelReportedLoad ? "LOADS" : "BLOCKED/NO LOAD (" + B.why + ")"}`);
    if (violations.length) log("  page CSP violations: " + JSON.stringify(violations));
    btn.disabled = false;
  });
})();
