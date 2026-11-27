PricingScreen is step 3: items slide in one at a time as idealo answers, with a running total beside them.

**Consumer provides:** `rows` (`{label, status: 'done' | 'searching' | 'queued' | 'estimate', price, matches}`), `banner` (ErrorBanner props), `onRetry`.

- **Mid-way:** 3 items priced, 1 searching (skeleton price), 2 queued.
- **idealo down:** a plain-words info banner ("idealo didn't respond. We switched to saved prices so you can continue."), the header badge reads "Saved prices", and items without a match show an estimate in grey with a Retry link.
Rows slide in quickly (240 ms); with reduced motion they simply appear.
