# Nutrition Tracker

An offline-first, privacy-oriented nutrition and weight diary PWA. This is an independent application; it does not share a codebase or data store with Fasting Tracker.

## Included in the first release

- **Food library:** reusable food definitions with independently optional protein, fat, carbohydrate and declared-energy values.
- **Barcode lookup:** optional barcode lookup through Open Food Facts. The lookup sends the barcode to that public service; returned nutrition values can be reviewed before saving.
- **Flexible serving basis:** per 100 g, 100 ml, one piece, one serving or a named custom unit. Fractional quantities are supported (for example, 0.5 can or 1.25 pieces).
- **Food diary:** dated and timed entries, meal labels, per-entry notes, editing and deletion.
- **Recipes:** locally stored recipes with ingredient quantities, per-serving nutrient calculations and one-tap diary logging. Foods referenced by recipes cannot be deleted or have their units changed until the recipe is updated or removed. Missing ingredient nutrients remain unknown.
- **Reminders:** optional daily local notifications for food logging or weight recording. Delivery is best-effort while the PWA is open; it is not guaranteed after the browser is closed.
- **Historical snapshots:** diary entries preserve the nutrient values used at logging time. Editing a food later does not rewrite previous entries.
- **Energy plausibility check:** compares declared kcal with the 4/9/4 macro estimate only when all three macros are known. It never replaces declared energy.
- **Inventory ledger:** purchases, signed adjustments, waste and optional diary-linked consumption deductions. Corrections are appended as ledger events rather than silently rewriting history.
- **Weight records:** multiple editable measurements, notes, selectable chart/history ranges, summary statistics, and kg/lb display. Values are stored canonically in kilograms.
- **Advanced analytics:** separate daily trend charts and known-data summaries for protein, fat, carbohydrates and declared energy, with selectable reporting periods.
- **Daily totals:** sums only known nutrient values. Unknown values remain unknown; they are not treated as zero.
- **Data portability:** SHA-256-verified JSON backup and restore, plus separate diary, weight and inventory CSV exports.
- **Localization:** English (US), English (UK), Spanish and French. Browser language is detected initially; the manual selection is saved. Food names and notes are never translated.
- **Settings:** language and system/light/dark appearance are configured in a dedicated section.
- **Offline PWA:** installable shell, IndexedDB persistence and versioned service-worker cache.

## Nutrient data model

Each nutrient field is optional and stored independently. A blank value means *unknown*; a recorded 0 means zero. The app does not infer energy from an incomplete macro set.

The approximate macro estimate is:

    energy (kcal) = 4 × protein (g) + 9 × fat (g) + 4 × carbohydrate (g)

This is a screening comparison, not a substitute for declared label energy. Food-specific energy factors, fibre, polyols, alcohol and label-rounding conventions can cause legitimate differences.

Nutrient values are entered per the food's defined basis quantity. Use 100 for g/ml label data and 1 for a single piece, serving, can or other custom unit. Diary amounts may be fractional.

## Data storage and privacy

- Records are stored in the browser's IndexedDB on the current device.
- No account, analytics or advertising is built in. Barcode lookup is an explicit user action that sends the entered barcode to Open Food Facts; food records remain local.
- Daily reminders use browser notifications and timers while the PWA is open. Browser suspension or closing the app can prevent delivery; reliable closed-app reminders require a push service.
- Clearing browser/site data can erase records. Export backups and keep a separate copy.
- Restoring a backup replaces the current local dataset after confirmation.
- JSON backups include a SHA-256 integrity checksum. A checksum detects accidental modification; it is not encryption.

## Run locally

Requires Node.js 20 or newer for the test suite. Serve the repository root over localhost; opening the HTML file directly does not enable service-worker installation.

    npm test
    npm run check

For example, with Python installed:

    python -m http.server 8000

Then open http://localhost:8000.

## Deploy with GitHub Pages

1. Open the repository's **Settings → Pages**.
2. Select **Deploy from a branch**.
3. Choose main and the root folder, then save.
4. Open the Pages URL over HTTPS. The service worker and install prompt require a secure context.

The manifest and service-worker paths are relative, so the app can be served from a repository subpath.

## Automated checks

GitHub Actions runs JavaScript syntax checks, unit tests, locale-key parity checks, HTML element-reference checks, manifest validation and service-worker precache asset checks on pushes and pull requests to main.

## Deliberate first-release exclusions

Meal templates, shopping lists, expiry-date tracking, custom micronutrients and cross-device synchronization remain planned. Cloud synchronization will require a separately secured sync service and user-configured backend credentials. The weight chart is a simple chronological trend, not a clinical analysis tool.

## Release status

**Current development milestone:** v0.3.0 (not yet released). The initial v0.1.0 candidate remains superseded by ongoing development.

See CHANGELOG.md for the release scope and changes.
