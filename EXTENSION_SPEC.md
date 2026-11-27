# idealo Wertcheck — Browser Extension Specification (Phase 6)

> **For Claude Code.** The web app from `SPEC.md` is already built and working. This file adds a browser extension on top of it. Read `SPEC.md` and `DESIGN_BRIEF.md` for context, but do not change the existing pipeline's behaviour. The extension is a **thin client**: all analysis stays in the existing Next.js server.
>
> **Start with the spike in §9 before building anything else.** Several browser behaviours (side panel in Brave, iframes, localhost access) must be confirmed on this machine first.

---

## 1. Goal

On an ImmoScout24 listing page (an "exposé"), show a **"Check furniture surcharge"** button. When the user clicks it, the extension reads *that page* in the user's own browser, sends it to the local Wertcheck server, and shows the result (the ruler, idealo-priced items, the letter) in a panel beside the listing.

Product framing: in production this would be an **idealo-branded extension** that meets tenants on rental sites and brings them into idealo. For the hackathon it's a local prototype.

Target browsers: Brave and Chrome (Manifest V3, same code).

---

## 2. Principles (MUST)

1. **Lightest touch.** The extension only reads the page the user is currently viewing, and only after the user clicks. No background crawling, no automatic navigation, no opening other listings, no polling.
2. **No secrets in the extension.** No API keys. The extension talks only to the local server (`http://localhost:3000`).
3. **Reuse, don't rebuild.** The panel UI is the existing web app, loaded in an iframe from the local server (§5). No duplicate React components inside the extension.
4. **Transparent.** The panel shows a one-line note: "Only this listing's text and photos are sent to your Wertcheck server."
5. **Resilient to layout changes.** Don't depend on fragile CSS selectors for data. Read the page text and let the existing LLM extraction find rent, surcharge and size.
6. **Same design system as the website.** Everything the extension shows (the button, the drawer, the side panel, the toolbar popup message) follows the design the website was built on: the tokens and visual concept in `DESIGN_BRIEF.md` and the components ported from the `/design` export. No new colours, fonts or component styles. Details in §4.7.
7. **Useful even without a stated surcharge.** Listings almost never state the furniture surcharge. The button's main job on a listing is to show the **fair furniture share** under the Berlin guideline and prepare the tenant to ask about it. The surcharge field is always available so tenants can enter the figure once they learn it (from the landlord or the lease). Details in §4.6.
8. **Never value furniture that isn't there.** Virtually staged photos (AI-edited or rendered furniture) must not be priced. Details in §4.5.

---

## 3. Structure

```
/extension
  manifest.json
  src/
    content.ts        # detects listing pages, injects button, extracts page data
    background.ts     # service worker: fetches images, calls local server, opens panel
    panel.html        # side panel page: hosts an iframe to the local server
    panel.ts
    drawer.ts         # fallback: in-page drawer (shadow DOM + iframe)
    shared.ts         # message types, constants
  icons/              # 16/32/48/128 px, yellow tape-measure tick on slate
```

Build with a minimal bundler (esbuild or Vite) into `/extension/dist`. Add `npm run ext:build` and `npm run ext:watch` to the root `package.json`.

### manifest.json (starting point; adjust after the spike)

```json
{
  "manifest_version": 3,
  "name": "idealo Wertcheck (prototype)",
  "version": "0.1.0",
  "description": "Check whether a furnished flat's furniture surcharge is fair, using idealo prices.",
  "permissions": ["sidePanel", "storage", "activeTab"],
  "host_permissions": [
    "https://www.immobilienscout24.de/*",
    "http://localhost:3000/*"
  ],
  "background": { "service_worker": "background.js", "type": "module" },
  "content_scripts": [{
    "matches": ["https://www.immobilienscout24.de/expose/*"],
    "js": ["content.js"],
    "run_at": "document_idle"
  }],
  "side_panel": { "default_path": "panel.html" },
  "action": { "default_title": "idealo Wertcheck" },
  "web_accessible_resources": [{
    "resources": ["panel.html", "panel.js"],
    "matches": ["https://www.immobilienscout24.de/*"]
  }],
  "icons": { "16": "icons/16.png", "48": "icons/48.png", "128": "icons/128.png" }
}
```

During the spike, open a real listing and check which host serves the listing photos. Add that image host to `host_permissions` (do not guess it).

---

## 4. Flow

```
User opens ImmoScout24 exposé
  → content.ts detects listing, injects button
User clicks button
  → content.ts extracts ListingPayload
  → message to background.ts
  → background.ts fetches up to 8 images (as the user's browser), converts to base64
  → POST http://localhost:3000/api/listing  → { sessionId }
  → opens side panel (or drawer fallback) at localhost:3000/panel?session=<id>
Panel runs the existing pipeline: extraction → compact review → idealo pricing → report → letter
```

### 4.1 Content script (`content.ts`)

- Run only on `https://www.immobilienscout24.de/expose/*`.
- **Furnished detection:** search the page text (case-insensitive) for `möbliert`, `Möblierung`, `Möblierungszuschlag`, `furnished`. If found, show the full button. If not, show nothing by default; the toolbar icon (§4.4) still lets the user run the check manually.
- **Button placement:** insert the button after the listing's main heading (`h1`). If no `h1` is found, show a floating button fixed at the bottom right. Render the button inside a **shadow DOM** so ImmoScout24's CSS can't affect it and ours can't leak into the page.
- **Button design:** follows DESIGN_BRIEF.md tokens: fair-yellow background `#F5C400`, ink text `#1D2733`, 8px radius, Archivo font with system fallback. Label: "Check furniture surcharge". Small subline: "via idealo Wertcheck".
- **On click, extract a `ListingPayload`:**

```ts
type ListingPayload = {
  url: string;              // location.href without query/hash
  title: string;            // h1 text or document.title
  pageText: string;         // main content innerText, whitespace-collapsed, max 30,000 chars
  imageUrls: string[];      // listing gallery images, deduped, largest resolution, max 8
  source: "immobilienscout24";
  stagingHints: string[];   // staging phrases found in page text or image captions (§4.5)
  temporaryUseHints: string[]; // temporary-use phrases found in page text (§5.3)
  extractedAt: string;
};
```

  - `pageText`: prefer the main content element (`main`, or the largest text container); fall back to `document.body.innerText`. Strip navigation, footer and cookie-banner text where easy.
  - `imageUrls`: collect from `<img>` `src`/`srcset` and `<source srcset>` inside the gallery area. Prefer the largest `srcset` candidate. Skip logos, agent photos, icons and anything under 300px. Keep page order, max 8.
- `stagingHints`: search the page text, image `alt` text and gallery captions for the phrases in §4.5 and collect every match.
- `temporaryUseHints`: search the page text for the temporary-use phrases in §5.3 and collect every match.
- Show a loading state on the button ("Checking…") until the panel opens. On error, show a short message under the button with a retry.
- **Single-page navigation:** ImmoScout24 may change the URL without reloading. Watch for URL changes (a `MutationObserver` plus a `popstate` listener) and re-run detection, without duplicating the button.

### 4.2 Background service worker (`background.ts`)

- Receives `ListingPayload` from the content script.
- Fetches each image URL (the service worker has host permission, so page CORS doesn't block it), with a 10 s timeout per image. Skip failures; continue with the rest.
- Converts images to base64 with their mime type. Does not resize (the server's sharp step does that).
- `POST http://localhost:3000/api/listing` with `{ ...payload, images: [{ mimeType, base64 }] }`. Timeout 20 s.
- On success: open the panel (§4.3) for the current tab with the returned `sessionId`.
- Errors and what the user sees (via a message back to the content script):
  - Server unreachable: "Wertcheck server isn't running. Start it with npm run dev."
  - Server error: "Something went wrong reading this listing. Try again."
  - No images fetched: continue with text only and note "No photos could be read; using the listing text only."

### 4.3 Opening the panel

**Primary: side panel.** Call `chrome.sidePanel.open({ tabId })` from the click flow. The side panel API requires a user gesture, so confirm in the spike that opening works when triggered by the content-script button click relayed to the service worker. If it doesn't, try opening the panel from the toolbar icon click (§4.4) as the gesture, with the payload already stored.

Store `sessionId` in `chrome.storage.session` keyed by `tabId`; `panel.ts` reads it and sets the iframe `src` to `http://localhost:3000/panel?session=<id>`.

**Fallback: in-page drawer** (`drawer.ts`), used automatically if the side panel can't open in this browser:
- A fixed panel on the right, 420px wide, full height, injected in a shadow DOM, sliding in from the right (respect reduced motion).
- Contains an iframe. Prefer `src = chrome.runtime.getURL("panel.html")` (an extension page, which then loads the localhost iframe) because ImmoScout24's content-security policy may block a direct localhost iframe. Confirm in the spike which works.
- A close button (×) and Esc to close. The page underneath stays usable.

Make the choice automatic and remember it in `chrome.storage.local`.

### 4.4 Toolbar icon

Clicking the extension icon on an ImmoScout24 exposé runs the same flow as the button (manual trigger, e.g. when furnished detection missed it). On any other site, the panel shows: "Open a furnished listing on ImmoScout24 to check its surcharge."

### 4.5 Virtually staged photos

Some listings show furniture that was added digitally to empty rooms (AI editing or 3D visualisation). Pricing that furniture would produce a false result, so the pipeline MUST detect and exclude it.

**Staging phrases** (case-insensitive, German and English): `künstlicher Intelligenz bearbeitet`, `mit KI bearbeitet`, `KI-bearbeitet`, `KI generiert`, `virtuell möbliert`, `virtuelles Home Staging`, `Home Staging`, `virtual staging`, `virtually staged`, `Visualisierung`, `Beispielbild`, `Symbolbild`, `Musterbild`, `rendering`.

**In the extension:** collect matches into `stagingHints` (§4.1).

**In the extraction prompt** (server, `SPEC.md` §6.2), add these rules:

```
8. If a photo shows a watermark or caption saying it was edited with AI,
   is a visualisation, rendering, example or symbol image, classify it as
   "staged" and do NOT list any furniture from it.
9. If another photo shows the same room empty (same windows, walls or
   floor), treat the furnished version as staged.
10. Built-in fitted-kitchen parts may still be real in staged photos;
    only list them if they also appear in an unstaged photo or the text
    mentions an Einbauküche.
```

Add `"staged"` to the `imageNotes.kind` enum in the extraction schema.

**Decision logic (server):**

| Situation | Result |
|---|---|
| Staging detected, listing not described as furnished | Skip the surcharge check. Panel shows: "These photos appear to be virtually staged. The furniture shown may not be included in the flat." Offer "Check anyway with my own item list" (opens the manual item editor). |
| Staging detected, listing *is* described as furnished | Run the check using only items from unstaged photos and the listing text. Show a notice: "Some photos appear to be virtually staged. We only counted furniture from the other photos and the description." |
| No staging hints, but the model marks photos as staged | Same as the rows above, based on the model's classification. |

Staged photos appear in the review list's file chips as "Staged photo, not counted".

### 4.6 Working without a stated surcharge (the normal case)

Most listings don't state the surcharge, and landlords aren't required to disclose it before signing. The extension is designed around that reality.

**On a listing, the panel's default result is the fair furniture share:**
- Headline: "Fair furniture share for this flat: up to €X/month" (the `allNew` guideline maximum from `SPEC.md` §2.2), with "€Y/month if the furniture is ~3 years old" (the `bestEstimate`).
- `VerdictHero` shows the ruler with only the yellow marker at €X, labelled "Guideline maximum". No red bar until a surcharge is entered.
- Below it, the item list with idealo prices, as usual.
- A clear prompt: "Know the furniture surcharge? Enter it from the landlord's answer or your lease."

**Surcharge input (same as the website):**
- The surcharge field, period selector (month/week/day/percent) and the cold/warm rent fields are the **same `LeaseFactsForm` component** the website uses, not a copy. Behaviour, validation and normalisation (`SPEC.md` §6.7) are identical.
- Entering a value triggers `/api/recalculate` and the ruler animates the red bar in, exactly as on the website.
- The field stays visible at the top of the report (collapsed to one line once filled: "Surcharge: €380/month · Edit").

**Keeping extension and website in sync:**
- Both use the same session on the server. Anything entered in the panel (surcharge, edited items, ages, prices) is saved to the session immediately, and "Open full report" opens the website on that same session with everything already filled in. Changes made on the website are visible if the panel is reopened for the same listing.
- Remember the last session per listing URL in `chrome.storage.local` (URL → sessionId, 7 days), so a tenant who returns to the listing after getting their lease can reopen it and just add the surcharge. Show "Last checked on 27 Nov · Reopen" on the button in that case. Sessions used this way must be kept on the server for 7 days (persist them to a local JSON file instead of only in memory).
- Any future change to `LeaseFactsForm`, the calculation or the verdict logic must apply to both automatically, because both use the same components and server routes. Never fork logic into the extension.

**"Ask before you sign" (new action, also added to the website):**
When no surcharge is known, the main action is a short, friendly message the tenant can send to the landlord or ask at the viewing. It is a polite request, not a legal demand, because before signing the landlord isn't obliged to answer.

German (to send) with English translation tab, generated from a template:

```
Guten Tag,

vielen Dank für Ihr Angebot. Bevor ich mich entscheide, hätte ich eine Frage
zur Möblierung: Wie hoch ist der in der Miete enthaltene Möblierungszuschlag,
und wie wurde er berechnet? Eine kurze Aufstellung der mitvermieteten
Einrichtungsgegenstände mit Anschaffungsjahr würde mir sehr helfen.

Mit freundlichen Grüßen
{tenantName}
```

Buttons: "Copy message". Below it, one line: "Before signing, landlords don't have to answer, but many will. Ask for the surcharge to be stated separately in the lease."

**Action order in the panel:**
- No surcharge known, not signed yet → "Ask before you sign" message (primary), fair share report.
- Surcharge entered → ruler with red bar, full verdict, then the formal information request letter (`SPEC.md` §6.8) for tenants who have already signed.
- Ask in `LeaseFactsForm`: "Have you signed the lease yet?" (yes / not yet). The formal letter is only offered as the primary action when the answer is "yes".

### 4.7 Design: follow the website's design system

The website was built on `DESIGN_BRIEF.md` and the Claude Design export in `/design`. The extension MUST look like part of the same product.

- **Single source of tokens.** Reuse the website's CSS variables and Tailwind token mapping (colours, Archivo typography, spacing scale, radius by role, dark mode). Export them into a shared file (e.g. `shared/tokens.css`) that both the web app and the extension import, so they can't drift apart. Never hardcode new hex values in the extension.
- **The panel is the website.** The side panel/drawer loads `/panel` from the web app (§5.3), so it uses the same components. Build `/panel` from the existing presentational components, not new ones; adapt layout for the narrow column only.
- **The injected button** follows the website's primary button exactly: fair-yellow background, ink text, 8px radius, Archivo with system fallback, the same focus ring, hover and disabled states. Load Archivo inside the shadow DOM from Google Fonts; if blocked, the system fallback stack must still look intentional.
- **The drawer chrome** (header bar, close button, edge) uses `--paper`, `--ink`, `--line` and the same header layout as `AppHeader`: "idealo Wertcheck" wordmark with the yellow tick, "Möbliert-Check" beside it in ink-muted.
- **The ruler stays the hero.** In the narrow panel, `VerdictHero` keeps the measuring-tape concept: same yellow marker, same red bar, same one animation (respect reduced motion). Scale the tick labels down; don't replace it with a simpler chart.
- **Notices** (staging, temporary use, server not running) use the website's `ErrorBanner`/`CaveatsPanel` styles and tone: plain words, calm, with a clear next step.
- **Dark mode** follows the browser setting, using the website's dark tokens.
- **Icons:** the extension icons use the same yellow tape-measure tick on slate as the wordmark.
- If the `/design` export and `DESIGN_BRIEF.md` disagree on visuals, follow the `/design` export, as the website does.

---

## 5. Server changes (Next.js app)

### 5.1 `POST /api/listing`

- Accepts the `ListingPayload` plus `images[]`.
- Validates with zod (max 8 images, max 20 MB each, `pageText` ≤ 30,000 chars).
- Creates a session in the existing in-memory store, treating `pageText` as pasted text and the images as uploaded files (run them through the existing normalization in `SPEC.md` §6.1).
- Records `source: "immobilienscout24"` and `url` (for display only; never sent to the LLM as instructions).
- Returns `{ sessionId }` quickly; extraction starts when the panel loads.

### 5.2 CORS

Allow requests from the extension's origin (`chrome-extension://<id>`) on `/api/listing` only. Read the allowed extension ID from an env var `EXTENSION_ORIGIN`; during development, allow any `chrome-extension://` origin. Keep everything else same-origin.

### 5.3 `/panel` route

A compact version of the existing flow for a narrow column (360–440px), reusing the existing presentational components:

1. **Header:** "idealo Wertcheck · Möbliert-Check", the listing title (one line, truncated), and the transparency note (§2.4).
2. **Extraction** starts automatically on load, with staged progress text.
3. **Compact review:** instead of the full ReviewScreen, show a summary line, e.g. "Found 6 items · 40 m²", with an "Edit" link that expands the full `ItemReviewList` and `LeaseFactsForm` inline. If the surcharge wasn't found (the normal case), don't block: continue to pricing and follow §4.6.
4. **Pricing** starts automatically after extraction unless the user opens Edit; `PricingProgress` as in the web app.
5. **Report:** `VerdictHero` first (the ruler scaled for the narrow width), then `ScenarioToggle`, then `ItemPriceTable` as a stacked list (item name, idealo price with link, current value), then `FurnishYourselfPanel` if it exists, then `NextStepsPanel` and `CaveatsPanel`.
6. **Letter:** opens within the panel; "Copy letter" works inside the iframe (use the Clipboard API with a fallback `textarea` + `execCommand('copy')`).
7. idealo links open in a **new tab** (`target="_blank" rel="noopener"`), never inside the iframe.
8. "Open full report" link opens the full web app for this session in a new tab.

Eligibility questions: default "Is the flat in Berlin?" from the listing text (ImmoScout24 addresses usually show the city); ask only if unclear.

**Temporary-use phrases** (case-insensitive): `auf Zeit`, `Wohnen auf Zeit`, `befristet`, `vorübergehend`, `Zwischenmiete`, `Semester`, `Praktikum`, `Studium`, `Studentenwohnheim`, `Studentenapartment`, `akademisches Jahr`, `temporary`, `short-term`. If any match (or `temporaryUseHints` is non-empty), preselect "Is it for temporary use only?" as "Not sure" and show the temporary-use caveat from `SPEC.md` §2.4. For student-housing wording, add: "Student residences can be exempt from parts of rent regulation."

If `stagingHints` is non-empty or the extraction marked photos as staged, apply the decision logic in §4.5 before pricing.

---

## 6. Edge cases

| Case | Behaviour |
|---|---|
| Listing isn't furnished | No button; toolbar icon still works |
| Surcharge not stated (the normal case) | Show the fair furniture share and the "Ask before you sign" message (§4.6); the surcharge field stays available |
| Tenant returns later with the surcharge from the lease | Button shows "Reopen"; same session; enter the surcharge and the full verdict appears (§4.6) |
| Only a total "warm" rent shown | Rent-brake panel hidden; surcharge check still works if a surcharge is stated |
| Listing has no photos / images fail to load | Text-only extraction with a note |
| Very long description | Truncate `pageText` at 30,000 chars, keep the beginning |
| Page navigation without reload | Re-detect; never duplicate the button |
| User clicks the button twice | Ignore while a check is running; reuse the session for the same URL within 10 minutes |
| Server not running | Clear message with the start command |
| Brave Shields blocks something | Show "If nothing happens, try lowering Brave Shields for this site" after 10 s with no response |
| ImmoScout24 shows a captcha / bot check | Do nothing special: the user completes it as normal; the extension only runs on click |
| Listing text in English | Extraction already handles both languages |
| Side panel unsupported | Automatic drawer fallback |
| Photos are virtually staged (AI-edited, renderings) | Follow §4.5: never price staged furniture; skip the check if the flat isn't furnished |
| Mix of staged and real photos | Count only items from real photos and the text; show the staging notice |
| Student / semester apartment | Temporary-use caveat plus the student-residence note (§5.3) |

---

## 7. Privacy

- Nothing is read or sent until the user clicks.
- Only the current listing's text and up to 8 of its photos are sent, and only to the local server.
- No browsing history, cookies or other tabs are accessed.
- The extension stores only `sessionId` per tab (session storage) and the panel-mode preference.

---

## 8. Install for the demo (Brave or Chrome)

1. `npm run ext:build`
2. Open `brave://extensions` (or `chrome://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select `/extension/dist`.
5. Pin the extension to the toolbar.
6. Make sure the web app is running (`npm run dev`).

Write these steps into `extension/README.md`.

---

## 9. Build order

**Step 0: Spike (do this first).** Build the smallest version that proves: (a) the content script injects a button on a real ImmoScout24 exposé in Brave; (b) the service worker can fetch one listing image and POST to `localhost:3000`; (c) the side panel opens from the button click in Brave, and if not, the drawer fallback works; (d) which iframe approach loads `localhost:3000/panel` without being blocked. Report the findings before continuing.

**Step 1:** content script extraction + background flow + `/api/listing`.
**Step 2:** `/panel` route with the compact flow, reusing existing components.
**Step 3:** edge cases from §6 in this order: surcharge missing, server not running, no images, double click, SPA navigation.
**Step 4:** README, icons, record the demo listing in `IDEALO_MODE=record`.

---

## 10. Demo script

1. Open a real furnished ImmoScout24 listing that states its furniture surcharge (prepared in advance).
2. Point out the "Check furniture surcharge" button next to the title.
3. Click it. The panel opens beside the listing, items appear with idealo prices, then the ruler animates.
4. Scroll to the letter: "Copy letter".
5. Close with: "Today, a prototype. In production: an idealo extension that meets tenants where they already are."

Run the demo listing once in `record` mode beforehand, and switch to `replay` if the venue Wi-Fi is unreliable.
