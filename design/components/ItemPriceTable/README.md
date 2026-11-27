ItemPriceTable lists every counted item with quantity, age, new price and value, ends with the total and the guideline maximum, and credits idealo.

**Consumer provides:** `items` (each with `short`, `qty`, `age`, `ageSource` `assumed` | `label`, `ageLabel`, `newPrice`, `url`, optional `status: 'estimate'`, optional `included: false` for not-counted rows), `scenario`.

- The ↗ icon sits beside the price and links to the idealo product page. It is never appended to button text.
- An assumed age carries an asterisk ("3 yrs*") and the footnote "Prices via idealo. * assumed age" is always shown.
- The value column follows the scenario: "Value if new" or "Current value" (new price × quantity × max(0, 1 − age / 10)).
- **Estimate prices** (not from idealo) are set in `estimate-text` with a dashed `estimate-grey` underline and the words "Estimate, no idealo match". Never yellow or green.
- Under 760px each row becomes two lines: name and value, then quantity, age and price.

Surface and 6px radius, hairline dividers, no shadow.
