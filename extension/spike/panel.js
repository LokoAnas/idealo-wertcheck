// Extension page used as (1) the side panel and (2) the iframe target for the in-page drawer.
// It embeds http://localhost:3000/panel in an iframe: that is approach C (and approach B when this
// page is itself inside the listing page's drawer).
const q = new URLSearchParams(location.search);
const via = q.get("via") || "sidepanel";
const frame = document.getElementById("frame");
const status = document.getElementById("status");
frame.src = `http://localhost:3000/panel?via=${encodeURIComponent(via)}&session=spike`;

let loaded = false;
window.addEventListener("message", (e) => {
  if (e.origin === "http://localhost:3000" && e.data?.wcSpike === "panel-loaded") {
    loaded = true;
    status.textContent = `iframe to localhost:3000/panel loaded (via=${via})`;
    // relay to the embedding page (the drawer case)
    window.parent?.postMessage({ wcSpike: "nested-panel-loaded", via }, "*");
  }
});
setTimeout(() => {
  if (!loaded) status.textContent = `no sign of localhost:3000/panel after 5 s (via=${via}): blocked, server down, or slow`;
}, 5000);
