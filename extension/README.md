# Wertcheck browser extension (Brave / Chrome)

Adds a **Check the furniture surcharge** button to furnished listings on ImmoScout24 and opens the Wertcheck
panel beside the listing. The extension is a thin client: it reads the listing text and photos in your browser
and sends them to **your own Wertcheck server** (`http://localhost:3000`). Nothing goes anywhere else.

## Install (Brave, Chrome, Edge)

1. Build it, from the repo root:
   ```bash
   npm install
   npm run ext:build
   ```
2. Open `brave://extensions` (Chrome: `chrome://extensions`).
3. Switch on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `extension/dist` folder.
5. Pin the Wertcheck icon (puzzle-piece menu → pin). The toolbar icon opens the panel on any listing page.
6. Start the server and leave it running:
   ```bash
   npm run dev
   ```
7. Open a furnished listing at `https://www.immobilienscout24.de/expose/…` and click the button under the title.

After you change extension code, run `npm run ext:build` again and press the reload icon on the extension card.
`npm run ext:watch` rebuilds on every save.

## What to expect

- The button only appears on furnished listings ("möbliert" in title or description). On any other expose page,
  the toolbar icon still opens the panel.
- Click: the panel opens at once, the listing is read, items are priced via idealo, the report appears.
- Enter the surcharge in the panel's "Surcharge" bar to get the verdict. Unanswered "Have you signed the lease yet?"
  counts as not signed, so the "Ask before you sign" message is offered first.
- Reload the listing later: the button says **Reopen** (listings are kept for 7 days on your server).
- "Open full report" in the panel continues the same session on the website.

## Edge cases

| Situation | Behaviour |
|---|---|
| Server not running | Panel and button say "Wertcheck server isn't running. Start it with npm run dev." Try again works once it is up. |
| No photos readable | Panel shows "No photos could be read; using the listing text only." |
| Double click | One session; a second click within 10 minutes reopens the same one. |
| Listing changes without reload (SPA) | Button follows the URL; never duplicated. |
| Brave Shields blocks photos | Hint to lower Shields for the site. |
| Browser without side panel | A drawer opens on the right side of the page instead. |

## Settings

- `EXTENSION_ORIGIN` (server `.env.local`): the extension's `chrome-extension://<id>` origin. In development any
  `chrome-extension://` origin is allowed on `POST /api/listing`; set it for anything else.
- The server address is fixed to `http://localhost:3000` in `extension/src/shared.ts`.

## Tests

```bash
npm test                 # includes extension/src/extract.test.ts
npm run ext:build:e2e    # test build for the browser e2e scripts: also matches the local stand-in listing
```

The stand-in page `http://localhost:3000/api/spike/listing` (dev only) imitates a listing for the e2e build.
Query parameters: `staged=1`, `student=1`, `furnished=0`, `photos=0`, `surcharge=1`.

## Demo

The demo listing is recorded in `fixtures/idealo/` (`IDEALO_MODE=record`). On a bad network use
`IDEALO_MODE=replay npm run dev`: prices come from the recordings, nothing else changes.

## Spike

`extension/spike/` holds the throw-away spike that confirmed the approach (side panel opened from the click,
photo fetching with host permissions, framing `/panel`). Not part of the build.
