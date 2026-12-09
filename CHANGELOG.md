# Changelog

## v0.2.0 — development milestone (not yet released)

- Moved language and appearance controls into a dedicated Settings section.
- Added separate daily trend charts for protein, fat, carbohydrates and recorded energy, with selectable periods.
- Added known-data averages and recorded-day counts without treating missing values as zero.
- Reworked Weight with an explicit edit/cancel state, measurement history limits, selectable chart ranges and summary statistics.
- Added responsive layouts, localized labels, offline precaching and automated analytics tests.

This milestone does not yet include barcode lookup, recipes, reminders or cloud synchronization. Those remain planned subsystems.


## v0.1.0 — initial release candidate

- Added an offline-first installable PWA shell with versioned service-worker caching.
- Added IndexedDB storage and an upgrade path for the early prototype's food and diary records.
- Added reusable food definitions with optional macro and declared-energy fields, multiple basis units and fractional quantities.
- Added the dated diary with meal labels, notes, editing, deletion and immutable nutrient snapshots.
- Added 4/9/4 energy plausibility checks that require all three macro values.
- Added an append-only inventory ledger with purchases, adjustments, waste and optional diary-linked deductions.
- Added weight history, a simple trend chart, kg/lb display and canonical kg storage.
- Added daily nutrient totals, SHA-256-verified JSON backup/restore and separate CSV exports.
- Added en-US, en-GB, Spanish and French interface strings, plus system/light/dark appearance.
- Added unit and integration checks in GitHub Actions.

This is a candidate scope, not a release declaration. Browser/device validation and a final successful CI run are required before tagging v0.1.0.
