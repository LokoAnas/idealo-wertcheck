AddDetailsScreen is step 1 and doubles as the empty state: a drop zone, a paste box, and one disabled button until there is something to read.

**Consumer provides:** `files` (`{name, status: 'ok' | 'error' | 'reading', message}`), `text`, `onText`, `onChoose`, `onCamera`, `onFiles`, `onRemoveFile`, `onExample`, `onSubmit`, `error` (`{title, message}`), `loading`, `stage`.

- **Empty:** "Find my furniture" is disabled and the hint "Add photos, your lease, or type what's in the flat" sits beside it.
- **Loading:** staged text ("Reading 6 photos…", "Reading your lease…", "Merging duplicates…") above skeleton rows in `line`. Never a bare spinner.
- **Error:** a plain-words ErrorBanner with a fix ("This PDF is password-protected. Upload an unlocked copy or type the surcharge.").
- "Take a photo" appears only on narrow (phone) widths.
