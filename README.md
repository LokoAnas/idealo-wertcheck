# idealo Wertcheck · Möbliert-Check

> *You can't refuse the furniture, but you can refuse to overpay for it.*

Check whether a furnished Berlin flat's furniture surcharge is fair: AI reads the listing and photos, prices each item through idealo, and compares the surcharge with Berlin's 2%-per-month guideline, as a website and a Brave/Chrome extension for ImmoScout24.

Built for the idealo challenge **"Build Something We Didn't Expect"** at the AI Agents Berlin hackathon (27 Nov 2026). A concept for idealo, not an idealo product.

---

## For the judges (2-minute read)

**The problem.** In Berlin, landlords of furnished flats add a *Möblierungszuschlag* (furniture surcharge) on top of the rent. Tenants can't tell whether €380 a month for "a sofa, a bed and a wardrobe" is reasonable. The Berlin Senate publishes a guideline (2% of the furniture's current value per month, 10-year useful life), but nobody has the current value of the furniture at hand.

**What we built.** Wertcheck turns that into a ruler: *what the guideline allows for this flat* against *what the landlord charges*.

1. **Read.** Upload photos, a lease, a screenshot or just type the inventory. Or, in the extension, click one button on an ImmoScout24 listing. Gemini extracts the furniture, the rent facts and the surcharge.
2. **Price with idealo.** Every item is priced with **live idealo data through the idealo MCP**: real products, real current offers, a link per item. This is the heart of the result, and every price is credited "Prices via idealo".
3. **Apply the Berlin rule.** `current value × 2% per month`, with the fitted kitchen excluded as the guideline requires. Both a "everything is brand new" upper bound and a best-estimate age scenario are computed.
4. **Show the gap.** A ruler hero says whether the surcharge is within the guideline or far above it, and by how much.
5. **Act on it.** Before signing: a ready-to-send *"ask before you sign"* message. After signing: a formal information-request letter (German, with English preview), printable as PDF with clickable idealo links.

| Judging criterion | Where to look |
|---|---|
| **Use of the data** | idealo MCP is the only source of prices: OAuth login, keep-alive scheduler, record/replay fixtures, a visible daily budget, per-item links. No idealo, no result. |
| **Meaningfulness** | Real law, real money: a concrete number a tenant can bring to a landlord or a tenants' association, plus the message or letter to do it. |
| **Creativity** | Not a price-comparison page: idealo as the *evidence* in a rent negotiation. A browser extension that brings the check to the listing itself. |
| **Execution** | 416 automated tests, typed end to end (zod at every boundary), EN/DE, design system with light/dark, print-ready report, the extension verified in Brave. |

### Try it in a minute

1. Follow **Quick start** below and open `http://localhost:3000`.
2. Press **Load example** (a text-only Neukölln flat, €380 surcharge) and go through *Review → Pricing → Report*.
3. Enter a surcharge in the bar at the top of the report and watch the verdict and the ruler change.
4. Try **Ask before you sign** and **Print**.
5. Optional: load the extension and open any furnished flat on ImmoScout24.

### Honest notes

- **Not legal advice.** The Berlin guideline is not binding; only a court decides. The app says so on every screen and in every printout.
- Prices are *new replacement prices* from idealo; the age discount follows the guideline's 10-year life.
- AI reads photos and can be wrong, so the review step lets the user fix every item. Virtually staged photos, personal belongings and props are detected and not counted.
- Runs locally on purpose: listing text and photos go only to your own server, then to Gemini and idealo for the check. No accounts, no database, "Delete my data" in the footer.

---

## How it works

```
photos · lease · text · ImmoScout24 listing
              │
              ▼
   Gemini vision  ──►  furniture items + lease facts   (zod-validated, prompt-injection safe)
              │
              ▼
   merge duplicates (fast model)  ──►  user review and edit
              │
              ▼
   idealo MCP  ──►  search per item  ──►  pick comparable products  ──►  new price + links
              │
              ▼
   Berlin guideline (lib/calc)  ──►  fair monthly maximum  vs.  landlord's surcharge
              │
              ▼
   ruler report · message / letter · print
```

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind 3, zod, Vitest. Gemini through `@google/genai`; idealo through the official MCP SDK.
- **idealo reliability:** OAuth session with a keep-alive scheduler (the gateway rejects an expired token without a 401), daily call budget, 24 h query cache, and **record/replay fixtures** (`fixtures/idealo/`) so the demo still works on bad venue Wi-Fi.
- **Privacy:** EXIF/GPS stripped from photos; no names or addresses sent to any API (the letter is filled in the browser); only the district is kept, never the street.
- **The extension is a thin client:** it reads the listing page, and the side panel shows the website's own `/panel` route, so there is one codebase and one set of components.

Specs: [`SPEC.md`](SPEC.md) (product, domain rules, pipeline), [`EXTENSION_SPEC.md`](EXTENSION_SPEC.md), [`DESIGN_BRIEF.md`](DESIGN_BRIEF.md).

---

## Quick start

Requires Node 20+.

```bash
git clone https://github.com/LokoAnas/idealo-wertcheck.git
cd idealo-wertcheck
npm install
cp .env.example .env.local      # then add your GEMINI_API_KEY
npm run llm:models              # picks the two Gemini models your key can use
npm run idealo:login            # one-time idealo sign-in in your browser
npm run dev                     # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Website at `localhost:3000` |
| `npm test` | All tests (416) |
| `npm run typecheck` | TypeScript check |
| `npm run example` | The built-in example through the whole pipeline in the terminal |
| `npm run idealo:probe` | Lists the idealo MCP tools and checks the session |

**No idealo access?** Set `IDEALO_MODE=replay` in `.env.local`. Prices then come from the recordings in `fixtures/idealo/`, and the app says "saved data" instead of "live". `IDEALO_MODE=record` writes new recordings from live calls.

**Gemini free tier:** the vision model is limited to about 20 requests a day. The app falls back to the fast model when the main one is out of quota or overloaded; a paid key removes the limit.

Never commit `.env.local` or `.idealo-auth.json`; both are in `.gitignore`.

---

## Browser extension (Brave, Chrome, Edge)

A "Check the furniture surcharge" button on furnished ImmoScout24 listings; the report opens in the side panel beside the listing.

```bash
npm run ext:build      # then in brave://extensions: Developer mode → Load unpacked → extension/dist
npm run dev            # the server must be running
```

Details, edge cases and the test build: [`extension/README.md`](extension/README.md).

---

## Project layout

| Path | Content |
|---|---|
| `app/` | Next.js routes: pages, `/panel` (extension), API routes |
| `components/` | Presentational UI (design-system components) |
| `containers/` | Screens wired to state and APIs |
| `lib/calc/` | The Berlin guideline: formula, ages, eligibility, verdict |
| `lib/llm/` | Gemini client, prompts, schemas |
| `lib/idealo/` | MCP client, OAuth session, search, cache, fixtures |
| `lib/listing/` | Listing hints: staging, temporary use, student housing, personal belongings |
| `extension/` | Chrome MV3 extension (content script, background, side panel) |
| `fixtures/idealo/` | Recorded idealo responses for replay |
| `design/` | Design tokens and components from the design export |

## License

See [`LICENSE`](LICENSE).
