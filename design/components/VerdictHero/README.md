VerdictHero is the signature element: a full-width tape-measure ruler in euros per month with a yellow marker at the guideline maximum and a red (or green) bar running out to what the landlord charges.

**Consumer provides:** `verdict`, `charged` (€/month or null), `fair` (guideline maximum for the active scenario), `scenario` (`new` | `best`), `overNew` / `overBest` (€/month above the guideline), `onLetter` (used by `cannot_compare`).

The axis adapts: it runs from €0 to the next round number above the larger of the two figures, with a labelled tick every 50 (or 5, 10, 20 for smaller ranges) and four minor ticks between. The figures hug their marks: €36 sits above the yellow marker, €380 below the end of the bar.

**Motion (the only orchestrated moment in the app):** the bar grows from €0 to the charged amount in about 900 ms (ease-out), then "10.6× the guideline maximum" fades in. With `prefers-reduced-motion` the final state shows at once. Changing scenario moves the marker and the multiple quickly (about 320 ms).

**The multiple** is rounded down to one decimal so it never overstates: 380 / 35.68 = 10.65 reads "10.6×".

**States**
- `far_above`, `well_above`, `slightly_above`: red bar, `over-red` figures.
- `within`: green bar that ends before the marker, "a month below it. That looks fair."
- `cannot_compare`: no bar, only the yellow marker, the sentence "Your lease doesn't state the surcharge" and the letter button.

**Don't** shrink it or put it in a card. If it needs more room, give it more room.
