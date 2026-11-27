PricingProgress is the live list of items and their idealo prices, each row in one of four states.

**Consumer provides:** `rows`, `onRetry`.

Every state has an icon and words: a check and "3 comparable" (done), a pulsing dot and "searching" with a skeleton price, a plain label (queued), an alert icon, "Estimate, no idealo match" and Retry (estimate, shown in `estimate-text` with a dashed `estimate-grey` underline). The list is an `aria-live` region.
