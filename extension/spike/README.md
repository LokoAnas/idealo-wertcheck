# Wertcheck extension: spike (EXTENSION_SPEC §9, step 0)

Throwaway code that proves the browser mechanics. Plain JS, no build step.

## Load it in Brave (or Chrome)

1. Start the web app: `npm run dev` (it must be on http://localhost:3000).
2. Open `brave://extensions`.
3. Switch on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder `extension/spike`
   (`/Users/anas/Projects/wertcheck/extension/spike`).
5. Pin it: puzzle-piece icon in the toolbar → pin "idealo Wertcheck (spike)".
6. After you edit any file in the folder, click the **reload** arrow on its card in
   `brave://extensions`. (Brave keeps the old service worker otherwise.)

## Try it

- Easiest (no ImmoScout24, no captcha): open http://localhost:3000/api/spike/listing
- Real site: open an ImmoScout24 exposé, `https://www.immobilienscout24.de/expose/<id>`.
  If it shows "Ich bin kein Roboter", solve it as you normally would; the extension does nothing
  until you click.

A yellow **Check furniture surcharge** button appears under the page's `h1` (or floats bottom right
if there is no `h1`). Click it. The text under the button reports, in order:

- `(c)` whether the side panel opened,
- `(b)` the image fetch from the page and the POST to localhost:3000, with a byte-for-byte check,
- `(d)` whether a direct iframe (A) and an extension-page iframe (B) loaded localhost:3000/panel.

The toolbar icon opens the side panel too (second gesture path).

## Everything is logged on the server

http://localhost:3000/api/spike shows every observation as JSON (page scan, image hosts, click,
side panel result, iframe results). Add `?clear=1` to empty it before a new try.
Send me the `page-scan` and `image-roundtrip` entries from a real exposé: they name the photo host
that has to go into `host_permissions`.
