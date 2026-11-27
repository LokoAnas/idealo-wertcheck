LeaseFactsForm holds the facts read from the lease so the user can correct them: surcharge and period, total rent (cold or warm), size and lease start.

**Consumer provides:** `lease` (`surcharge`, `period`, `totalRent`, `rentKind`, `size`, `start`).

Every field has a visible label. Number inputs are right-aligned with tabular numerals. If the surcharge is not stated, leave it empty: the report then uses the `cannot_compare` verdict.
