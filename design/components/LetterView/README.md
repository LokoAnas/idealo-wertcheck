LetterView renders the information request letter on a paper sheet, German to send or English to understand, with editable highlighted placeholders.

**Consumer provides:** `lang` (`de` | `en`), `fields` (`landlordName`, `flatAddress`, `leaseStart`, `deadline`, `tenantName`), `onField(key, value)`.

Uses `sheet` and `sheet-ink`, which stay light in dark theme: paper stays paper. The placeholder fill (#FFF1B0) and underline (#1D2733) are fixed for the same reason. On the English tab the same fields show their values read-only (dotted underline). The deadline defaults to today plus 28 days. Content is the § 556g Abs. 3 BGB information request; never add a complaint (Rüge) or court wording.
