ReportScreen is the result screen and the one the whole product is judged by: it shows what the landlord charges against what the Berlin guideline allows, drawn to scale on a measuring tape.

**Consumer provides:** `items` (default: the Neukölln demo flat), `verdict` (`far_above` | `well_above` | `slightly_above` | `within` | `cannot_compare`), `charged` (€ per month, null when the lease does not state it), `onLetter`, `onPrint`, `warnings` (eligibility caveats for CaveatsPanel).

Order on the page, top to bottom: headline with verdict icon, VerdictHero, ScenarioToggle, ItemPriceTable beside NextStepsPanel, CaveatsPanel, RentBrakePanel. At narrow widths (container under 760px) everything stacks and the table turns into two-line rows.

**Do**
- Keep the headline factual: "far above the Berlin guideline", never "illegal".
- Give `cannot_compare` the letter as the main action (the hero carries the button).
- Re-mount VerdictHero (change its `key`) when the report opens so the bar growth plays once.

**Don't**
- Don't add cards or shadows around the table, panels or hero. Rows and thin dividers only.
- Don't colour the estimate scenario yellow or green.
