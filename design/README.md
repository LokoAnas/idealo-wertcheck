idealo Wertcheck is a concept for idealo that answers one question: what is my stuff actually worth? Its first feature, **Möbliert-Check**, tells Berlin tenants whether the furniture surcharge on a furnished flat is fair, using live idealo prices and the Berlin guideline (2% a month of the furniture's current value, 10-year useful life). It is presented as a concept, not an official idealo product. The header shows "idealo Wertcheck" as the product and "Möbliert-Check" as the feature.

Audience: tenants in Berlin, many of them newcomers and expats, often anxious about their landlord and unsure of their rights. Secondary audience: a hackathon jury watching a projector. Build for 1440px laptops and 390px phones.

## Content fundamentals

Voice: a knowledgeable friend with a measuring tape. Factual, calm, never alarmist, never legalistic.

- Address the user as "you" and "your lease". Sentence case everywhere, including buttons and headings. No all-caps labels, no eyebrow labels above headings, no emoji, no exclamation marks.
- State numbers, not verdicts, wherever possible. Write "the guideline suggests a maximum of €36", "far above the Berlin guideline", "up to €344 a month above it". Never write "your landlord is breaking the law", "illegal" or "rip-off".
- Never advise withholding rent or paying less. The only document the app writes is a polite information request.
- Errors say what happened and what to do, in one or two sentences: "idealo didn't respond. We switched to saved prices so you can continue." / "This PDF is password-protected. Upload an unlocked copy or type the surcharge."
- Credit idealo next to every price: "Prices via idealo". Fallback prices are labelled "Estimate, no idealo match".
- Real copy to reuse: "Is your furniture surcharge fair?", "Find my furniture", "Try an example", "Price items with idealo", "Write the letter", "Copy letter", "Print report". Button labels are verbs, never "Submit".
- The letter is always German, with an English tab ("German (to send)", "English (to understand)") that is a translation to understand, not to send.
- Footer caveat, always: "Not legal advice. The Berlin guideline isn't binding; only a court decides."

## Visual foundations

**Concept: the measuring tape.** Spend all the boldness on one element: the tape-measure ruler in `VerdictHero` on the `ReportScreen`, a euro scale with a yellow marker at the guideline maximum (€36) and a red bar running out to what the landlord charges (€380). Everything else stays quiet: rows with thin dividers instead of cards, generous whitespace, left-aligned content at a maximum width of 1120px.

**Colour.** Page ground is `paper`; inputs, the ruler tape, the item table and the letter sit on `surface`. Text is `ink`, secondary text `ink-muted`; dividers are `line` (decorative only). Control borders use `field-border` so they reach 3:1.
- `fair-yellow` (Berlin tram yellow) means "the fair line": the guideline marker, the primary button, the active step, the focus ring. Text on it is `on-yellow`. Yellow is only 1.5:1 on `paper`, so a yellow shape is always outlined in `ink` or carries `ink` text; never set text in yellow.
- `over-red` is the charged amount and overpayment figures; `on-red` goes on red fills. `ok-green` fills the "looks fair" bar (text on it `on-green`); green text uses `ok-green-text`, which lightens in dark theme.
- `estimate-grey` marks prices that did not come from idealo (dashed underline, hatch); the words use `estimate-text`. Estimates are never yellow or green.
- Colour is never the only signal: every verdict and status carries an icon and words. Red and green differ in lightness and always travel with a check or alert icon.
- Dark theme: `paper` #12171D, `surface` #1A2129, `ink` #E9ECEA; yellow and green fills stay, red lightens to #E0574B. The letter `sheet` stays light, because paper stays paper.

**Type.** One family, Archivo (Google Fonts, variable width axis). Headlines, figures and the wordmark use the expanded width (`font-stretch: 125%`, weight 700, tabular numerals): apply the `.wc-display` class, which the type styles `figure-64`, `headline-40`, `headline-28` and `figure-20` assume. Body and UI use normal width, 400 or 500. Scale 14 / 16 / 20 / 28 / 40 / 64; 64 is reserved for the ruler figures and the multiple in `VerdictHero`. Sentence case. No monospace. Keep text lines under 72 characters.

**Space and shape.** Spacing scale `space-4` … `space-72` (4, 8, 12, 16, 24, 32, 48, 72). Radius by role: `radius-input` 6px (inputs, the table, the ruler tape), `radius-button` 8px, `radius-pill` (file chips, status badge, step numbers), `radius-sheet` 2px (the letter). No shadows anywhere except `shadow-sheet` under the letter, so it reads as paper.

**Borders and focus.** Controls have a 1.5px `field-border` edge; the primary button has a 1.5px `ink` edge on `fair-yellow`. Focus is a solid ring: a 2px `ink` ring hugging the control with a 3px `fair-yellow` ring outside it, visible on `paper`, `surface` and both themes. Interactive rows hover by underline or fill change only.

**Layout.** Left-aligned, 1120px maximum, 24px gutters (16px on phones). The layouts respond to the width of their own container (under 760px they stack), so the same component works in a 390px frame. The report is one column of: headline, ruler, scenario toggle, then the item table beside the next-steps panel, then caveats.

**Motion.** One orchestrated moment: when the report opens, the red bar grows from €0 to the charged amount (about 900ms, ease-out), then "10.6× the guideline maximum" fades in. Everything else is quick and subtle (rows sliding in during pricing, toggles). With `prefers-reduced-motion` all of it shows its final state at once.

**States.** Loading is skeleton rows in `line` plus staged text ("Reading 6 photos…", "Reading your lease…", "Merging duplicates…"), never a bare spinner. The `AddDetailsScreen` is the empty state; its button stays disabled with the hint "Add photos, your lease, or type what's in the flat".

## Iconography

Icons are small stroke glyphs (1.75px, round caps, `currentColor`) drawn in the bundle: check, x, alert, info, help, arrow (↗ beside idealo prices), plus, minus, chevron, file, camera, upload, copy, print, and line icons for sofa, bed, wardrobe, table, fridge, washing machine and kitchen. No icon font, no emoji. The ↗ sits beside a price and links to the idealo product page; it is never appended to button text. The wordmark carries a small yellow tick mark like a tape-measure tick. No idealo logo is included in this system; the product name is set in plain type. If a real idealo mark is needed, it must be supplied by idealo.

## How to build with it

1. Load `tokens.css`, `components/bundle.css`, React 18, then `components/bundle.js`; components live on `window.Wertcheck`. Wrap everything in an element with class `wc-page` (it sets the font, the colours and the container the narrow layout responds to).
2. Compose the flow as `AppHeader`, `StepIndicator`, one screen (`AddDetailsScreen`, `ReviewScreen`, `PricingScreen`, `ReportScreen`, `LetterScreen`), `AppFooter`. Component names match the code base exactly; keep props, containers and data flow, and replace only the presentation.
3. Sample data for every screen is `Wertcheck.demo`: a 40 m² furnished flat in Berlin-Neukölln, €1,250 cold rent of which €380 a month is furniture surcharge. Six items priced on idealo (sofa €399, bed + mattress €349, wardrobe €179, table + 2 chairs €149, fridge-freezer €329 with label age 2023, washing machine €379; other ages assumed at 3 years); the fitted kitchen is not counted. Totals: €1,784 new value, so a guideline maximum of €36 a month even if everything were new, €25 a month as the best estimate; 10.6× the guideline maximum; about €344 a month and €4,132 a year above it.
4. Use `ReportScreen` first and last: it is the screen people remember. Give `VerdictHero` more space rather than less.
