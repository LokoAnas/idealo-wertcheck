# idealo Wertcheck · Möbliert-Check

> *You can't refuse the furniture, but you can refuse to overpay for it.*

Berlin landlords add a **furniture surcharge** to furnished flats. Is it fair? Wertcheck prices the furniture with **live idealo data** and checks it against Berlin's official guideline (2% of the furniture's value per month).

**Live demo: https://idealo-wertcheck-production.up.railway.app**

Built for the idealo challenge *"Build Something We Didn't Expect"*, AI Agents Berlin hackathon.

<p>
  <img src="docs/images/report.png" alt="Result: surcharge far above the Berlin guideline, shown on a ruler" width="62%">
  <img src="docs/images/extension-panel.png" alt="The same check in the browser extension's side panel" width="30%">
</p>

## How it works

1. **Read:** photos, lease or listing text → Gemini lists every furniture item. Or click one button on an ImmoScout24 listing (browser extension).
2. **Price:** every item is priced through the **idealo MCP**, with a product link each. No idealo, no result.
3. **Check:** current value × 2% per month (10-year life, fitted kitchen excluded) = the fair maximum.
4. **Act:** the ruler shows the gap, then a ready-made message *before signing* or a formal letter *after*.

## Run it

```bash
npm install
cp .env.example .env.local     # add GEMINI_API_KEY
npm run llm:models && npm run idealo:login
npm run dev                    # http://localhost:3000 → "Load example"
```

No idealo login? Set `IDEALO_MODE=replay` to use the recorded prices in `fixtures/`.

**Extension (Brave/Chrome):** download it with the button on the [live site](https://idealo-wertcheck-production.up.railway.app), or build it: `npm run ext:build`, then `brave://extensions` → Developer mode → Load unpacked → `extension/dist`. Details: [extension/README.md](extension/README.md).

## Good to know

- Not legal advice; the guideline is not binding.
- Local app, no accounts. Listing text and photos go only to your server, Gemini and idealo.
- English and German, light and dark, 416 tests.
- Specs: [SPEC.md](SPEC.md), [EXTENSION_SPEC.md](EXTENSION_SPEC.md).
