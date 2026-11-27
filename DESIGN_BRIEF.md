# idealo Wertcheck · Möbliert-Check — Design Brief (for Claude Design)

> Use this brief in Claude Design to create the screens. Screen names, component names and sample numbers match `SPEC.md` §10 and §13, so the export can be wired straight into the code. Section 7 has the paste-ready prompt with everything filled in.

---

## 1. What we're designing

**Naming:** the product is **idealo Wertcheck** (a concept for idealo: "what is my stuff actually worth?"). This feature is **Möbliert-Check**. The header shows both: "idealo Wertcheck" as the product name, "Möbliert-Check" as the feature name. It is presented as a concept, not an official idealo product.

**What it does:** checks whether the furniture surcharge on a furnished Berlin flat is fair, using live idealo prices and the Berlin guideline (2% per month of the furniture's current value).

**Audience:** tenants in Berlin, many of them newcomers and expats, often anxious about their landlord and unsure of their rights. Secondary audience: the hackathon jury watching a projector.

**Primary job of the design:** make one number unforgettable: what the landlord charges versus what the guideline allows. Everything else is calm, clear and trustworthy.

**Tone:** a knowledgeable friend with a measuring tape. Factual, never alarmist, never legalistic.

---

## 2. Visual concept: "the measuring tape"

Furniture, moving flats, measuring. The signature element is a **tape-measure ruler** in the report (`VerdictHero`): a horizontal scale in euros with tick marks, a **yellow marker** at the guideline maximum, and a **red bar** running out to what the landlord charges. Seeing €36 sit at the very start of the tape while the bar runs to €380 is the moment the audience reacts to.

The yellow is a nod to Berlin's trams and U-Bahn: local, recognisable, optimistic. It marks "the fair line" throughout the app.

Spend all the boldness on the ruler. Everything around it stays quiet: rows instead of cards, thin dividers, generous whitespace.

---

## 3. Design tokens

### Colour

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#F3F4F1` | Page background (cool, slightly green-grey; not cream) |
| `--surface` | `#FFFFFF` | Inputs, table background, letter sheet |
| `--ink` | `#1D2733` | Text, primary lines (deep slate, not black) |
| `--ink-muted` | `#5B6570` | Secondary text, captions |
| `--line` | `#C8CCC6` | Dividers, ruler ticks, borders |
| `--fair-yellow` | `#F5C400` | Guideline-maximum marker, primary button, focus ring, active step |
| `--over-red` | `#C2362B` | Charged/overpayment bar and figures |
| `--ok-green` | `#2F7A57` | "Looks fair" verdict, matched-price status |
| `--estimate-grey` | `#8A939B` | Fallback/estimated prices (not from idealo) |

**Dark mode:** `--paper #12171D`, `--surface #1A2129`, `--ink #E9ECEA`, `--ink-muted #A3ACB4`, `--line #34404B`; yellow and green stay, red lightens to `#E0574B` for contrast. Primary button text on yellow is always `#1D2733`.

Colour is never the only signal: verdicts always carry an icon and words.

### Type

One family: **Archivo** (Google Fonts, variable width axis).
- Big figures and headlines: Archivo at `font-stretch: 125%` (expanded), weight 700, tabular numerals.
- Body and UI: Archivo normal width, weight 400/500, 16px base, line-height 1.5.
- Scale: 14 / 16 / 20 / 28 / 40 / 64 (64 only for the ruler figures in `VerdictHero`).
- Sentence case everywhere. No all-caps labels, no monospace, no eyebrow labels above headings.

### Shape and space
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 72.
- Radius by role, not one value for everything: inputs and table 6px, buttons 8px, file chips fully rounded, the letter sheet 2px (paper-like).
- Shadows: none, except a single soft shadow under the letter sheet so it reads as paper.
- Content max width 1120px, left-aligned. Long text lines under 72 characters.

### Motion
One orchestrated moment only: when the report opens, the red bar grows from €0 to the charged amount (~900ms, ease-out), then the multiple ("10.6× the guideline maximum") fades in. With `prefers-reduced-motion`, show the final state immediately. Interaction feedback (toggles, item rows appearing during pricing) is quick and subtle.

---

## 4. Screens and layout

A real five-step sequence, so the `StepIndicator` uses numbers: 1 Add details, 2 Review, 3 Prices, 4 Result, 5 Letter.

### `AppHeader` (all screens)
```
idealo Wertcheck  Möbliert-Check          [● idealo live]   [EN | DE]
```
"idealo Wertcheck" is the product wordmark in expanded Archivo with a small yellow tick mark (like a tape-measure tick). "Möbliert-Check" sits beside it in normal width, ink-muted. A small "Concept" note can sit in the footer, not the header.

### Step 1 — `AddDetailsScreen`
```
┌─────────────────────────────────────────────────────────────┐
│ Is your furniture surcharge fair?                           │
│ Add photos of the flat, your lease, or just list what's in  │
│ it. We price every item with idealo and check it against    │
│ the Berlin guideline.                                       │
│                                                             │
│ ┌ DropZone ─────────────────────────────────────────────┐   │
│ │  Drop photos, a lease PDF or a listing screenshot      │   │
│ │  JPG, PNG, HEIC, PDF, DOCX, up to 25 files             │   │
│ │  [Choose files]   [Take a photo] (mobile only)         │   │
│ └────────────────────────────────────────────────────────┘   │
│  (FileChip) sofa.heic ✓   (FileChip) lease.pdf ✓            │
│  (FileChip) video.mov ✕ Videos aren't supported             │
│                                                             │
│ PasteBox: "Or type what's in the flat, or paste a listing"  │
│ [ textarea ]                                                │
│                                                             │
│ [Find my furniture]        Try an example                   │
└─────────────────────────────────────────────────────────────┘
```

### Step 2 — `ReviewScreen`
Two columns on desktop: item list (left, wide), lease facts and eligibility questions (right, narrow). Stacked on mobile.
```
Here's what we found. Check it before we look up prices.

ItemReviewList                                  LeaseFactsForm
[thumb] 3-seater fabric sofa, grey   1 ▴▾  ✓    Furniture surcharge  [ 380 ] € per [month ▾]
        Good condition, 3 yrs (assumed)         Total rent           [1250 ] €  ◉ cold ○ warm
[thumb] Double bed 140×200 + mattress 1 ▴▾  ✓   Size                 [  40 ] m²
[thumb] 2-door wardrobe, white       1 ▴▾  ✓    Lease start          [01.12.2026]
[thumb] Dining table + 2 chairs      1 ▴▾  ✓
[thumb] Fridge-freezer               1 ▴▾  ✓    EligibilityQuestions
[thumb] Washing machine  Please check 1 ▴▾ ✓    Is the flat in Berlin?          Yes  No  Not sure
+ Add an item                                   Is it for temporary use only?   Yes  No  Not sure
                                                Is it a new build (after 2014)? Yes  No  Not sure
▸ Not counted (1)
  Fitted kitchen: already counted in the Berlin rent index

[Price items with idealo]
```

### Step 3 — `PricingScreen`
Rows slide in one at a time as idealo answers. A running total on the right.
```
Looking up prices on idealo…                         Running total
✓ 3-seater fabric sofa        €399  (3 comparable)     €927
✓ Double bed + mattress       €349
✓ 2-door wardrobe             €179
… Dining table + 2 chairs     searching
  Fridge-freezer
  Washing machine
```

### Step 4 — `ReportScreen` (the hero)
```
Your surcharge is far above the Berlin guideline.

VerdictHero (the measuring tape, full width)
 €0   50   100   150   200   250   300   350   400
 |''''|''''|''''|''''|''''|''''|''''|''''|''''|
 ▲ €36  guideline maximum, even if everything were new   (yellow)
 ████████████████████████████████████████████  €380 you pay   (red)

 10.6× the guideline maximum
 Up to €344 a month above it, about €4,132 a year

ScenarioToggle:  (● Even if new)  ( Best estimate: €25 )

ItemPriceTable                                         NextStepsPanel
Item                Qty  Age        New price  Value   1 Ask how it was calculated
Sofa, 3-seater       1   3 yrs*     €399 ↗     €279      [Write the letter]
Bed + mattress       1   3 yrs*     €349 ↗     €244    2 Get advice from a tenants'
Wardrobe             1   3 yrs*     €179 ↗     €125      association
Table + 2 chairs     1   3 yrs*     €149 ↗     €104    3 Keep this report
Fridge-freezer       1   label 2023 €329 ↗     €230      [Print report]
Washing machine      1   3 yrs*     €379 ↗     €265
Fitted kitchen       —   not counted
Prices via idealo. * assumed age

CaveatsPanel (quiet, ink-muted, always visible)
▸ RentBrakePanel: Rough rent-brake check (optional)
```
The ↗ marks a link to the idealo product page; it appears beside prices, not appended to button text.

Verdict variants for the headline and ruler:
- `within` (green): "This surcharge looks fair under the Berlin guideline." The bar ends before the yellow marker and is green instead of red.
- `slightly_above`, `well_above`, `far_above` (red): headline wording scales; never accusatory.
- `cannot_compare`: no bar. The ruler shows only the yellow marker, with "Your lease doesn't state the surcharge. Ask your landlord how it was calculated." and the letter as the primary button.

### Step 5 — `LetterScreen`
A paper sheet (white, 2px radius, the only shadow in the app) with the German letter; tabs "German (to send)" and "English (to understand)"; editable placeholder fields highlighted in pale yellow; buttons "Copy letter" and "Print".

### Global states
- **Loading:** skeleton rows in `--line`, never spinners alone. Staged text: "Reading 6 photos…", "Reading your lease…", "Merging duplicates…".
- **Error:** `ErrorBanner` in plain words with a fix: "idealo didn't respond. We switched to saved prices so you can continue." / "This PDF is password-protected. Upload an unlocked copy or type the surcharge."
- **Empty:** the `AddDetailsScreen` itself is the empty state; the button stays disabled with the hint "Add photos, your lease, or type what's in the flat".
- **Estimate prices:** in `--estimate-grey` with "Estimate, no idealo match"; never yellow or green.

### `AppFooter`
"Not legal advice. The Berlin guideline isn't binding; only a court decides." · "Prices via idealo" · "A concept for idealo" · "Delete my data"

---

## 5. Component list (names must match the code)

`AppHeader`, `StatusBadge`, `LocaleToggle`, `StepIndicator`, `AddDetailsScreen`, `DropZone`, `FileChip`, `PasteBox`, `LoadExampleButton`, `ReviewScreen`, `ItemReviewList`, `ItemRow`, `AddItemRow`, `NotCountedGroup`, `LeaseFactsForm`, `EligibilityQuestions`, `PricingScreen`, `PricingProgress`, `ReportScreen`, `VerdictHero`, `ScenarioToggle`, `ItemPriceTable`, `CaveatsPanel`, `RentBrakePanel`, `NextStepsPanel`, `LetterScreen`, `LetterView`, `ErrorBanner`, `Toast`, `AppFooter`.

---

## 6. Sample data for every screen

Use the demo case from `SPEC.md` §13: a 40 m² furnished flat in Berlin-Neukölln, €1,250 cold rent, of which €380/month furniture surcharge. Items with idealo prices: 3-seater fabric sofa €399, double bed 140x200 + mattress €349, 2-door wardrobe €179, dining table + 2 chairs €149, fridge-freezer €329 (age from label: 2023), washing machine €379; other ages assumed 3 years. Fitted kitchen: not counted. Totals: €1,784 new value → €36/month guideline maximum even if everything were new; €25/month best estimate; 10.6× ratio; about €344/month and €4,132/year above the guideline.

---

## 7. Paste-ready prompt for Claude Design

If Claude Design lets you attach files, attach this file too. Then paste:

```
Design a responsive web app called "idealo Wertcheck" (a concept for idealo),
featuring "Möbliert-Check": a tool that tells Berlin tenants whether their
furniture surcharge is fair, using live idealo prices and the Berlin guideline
(2% per month of the furniture's current value). The header shows
"idealo Wertcheck" as the product name and "Möbliert-Check" as the feature name.

Create 5 screens as a numbered flow: AddDetailsScreen, ReviewScreen,
PricingScreen, ReportScreen, LetterScreen, plus AppHeader and AppFooter.
Use exactly these component names: AppHeader, StatusBadge, LocaleToggle,
StepIndicator, AddDetailsScreen, DropZone, FileChip, PasteBox,
LoadExampleButton, ReviewScreen, ItemReviewList, ItemRow, AddItemRow,
NotCountedGroup, LeaseFactsForm, EligibilityQuestions, PricingScreen,
PricingProgress, ReportScreen, VerdictHero, ScenarioToggle, ItemPriceTable,
CaveatsPanel, RentBrakePanel, NextStepsPanel, LetterScreen, LetterView,
ErrorBanner, Toast, AppFooter.

Visual concept: "the measuring tape". The signature element is VerdictHero on
the ReportScreen: a horizontal tape-measure ruler in euros with tick marks, a
yellow marker at the guideline maximum (€36) and a red bar running out to what
the landlord charges (€380), with "10.6× the guideline maximum" in large
expanded type. Spend all visual boldness on this ruler; keep everything else
quiet: rows with thin dividers instead of cards, generous whitespace,
left-aligned, max width 1120px.

Tokens: paper #F3F4F1, surface #FFFFFF, ink #1D2733, ink-muted #5B6570,
line #C8CCC6, fair-yellow #F5C400 (Berlin tram yellow, used for the guideline
marker, primary buttons, focus ring, active step), over-red #C2362B,
ok-green #2F7A57, estimate-grey #8A939B. Include a dark mode
(paper #12171D, surface #1A2129, ink #E9ECEA, red lightened to #E0574B).
Type: Archivo only. Expanded width (font-stretch 125%, 700) with tabular
numerals for headlines and figures; normal width for UI and body.
Sentence case, no all-caps labels, no monospace, no eyebrow labels.
Radius by role: inputs 6px, buttons 8px, file chips pill, letter sheet 2px.
No shadows except under the letter sheet.
Motion: one moment only — the red bar grows to €380 when the report opens,
then the ratio appears. Respect reduced motion.

Sample data: a 40 m² furnished flat in Berlin-Neukölln, €1,250 cold rent, of
which €380/month furniture surcharge. Items with idealo prices: 3-seater fabric
sofa €399, double bed 140x200 + mattress €349, 2-door wardrobe €179, dining
table + 2 chairs €149, fridge-freezer €329 (age from label: 2023), washing
machine €379; ages otherwise assumed 3 years. Fitted kitchen: not counted
(already in the Berlin rent index). Totals: €1,784 new value → €36/month
guideline maximum even if everything were new; €25/month best estimate;
10.6× ratio; about €344/month and €4,132/year above the guideline.

Show these states: verdict variants (within/green, far_above/red,
cannot_compare with only the yellow marker and the letter as main action),
loading skeletons, an ErrorBanner ("idealo didn't respond. We switched to
saved prices so you can continue."), estimate prices in grey labelled
"Estimate, no idealo match", and the mobile layout (390px) for
AddDetailsScreen and ReportScreen.
Credit idealo next to every price ("Prices via idealo").
The LetterScreen shows a German information request letter on a paper sheet,
with tabs "German (to send)" and "English (to understand)".
Tone: a knowledgeable friend with a measuring tape — factual, calm,
never alarmist or legalistic.
```

### Follow-up prompts for refining

- "Make the ruler in VerdictHero larger and give it more space; it's the hero of the demo."
- "Show the PricingScreen mid-way, with 3 items priced and 3 still loading."
- "Check every screen against the tokens and fix anything that drifted."

Spend most refinement time on the **ReportScreen**: it's the screen the jury will remember.

---

## 8. Hand-off to Claude Code

1. Finish the design in Claude Design and export or copy its code.
2. Save the export into a `/design` folder inside the project folder (keep it as-is). The Claude desktop app reads it from there.
3. Paste this into Claude Code:

```
The Claude Design export is now in /design. Follow DESIGN_BRIEF.md §8:
replace the presentational components with the design, keep all props,
containers and data flow unchanged, and map the tokens into
tailwind.config.ts. If the design and the spec disagree on behavior, the
spec wins; on visuals, the design wins.
```

4. If the design and the spec disagree on behaviour, the spec wins; on visuals, the design wins.
