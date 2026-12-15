# Nutrition Tracker

An offline-first, privacy-oriented nutrition and weight diary PWA. It is an independent application and does not share code or data with Fasting Tracker.

**Current release:** v0.11.0. Preparation profiles use selectable tiles, with suggested and custom preparations created as independent profiles with blank nutrition values.

## Main features

- **Food library:** define foods once and reuse them. Protein, fat, carbohydrate, fibre and declared energy are independently optional. Carbohydrate-label convention is recorded per food (EU or US); US total carbohydrate is normalized only when fibre is known.
- **Beverage diary:** record plain water, tea and coffee in one compact panel with volume shortcuts, editable time and Undo. New records automatically use the selected Diary date. Milk and other drinks with nutritional values are Foods with beverage properties. Total beverage, non-alcoholic beverage and plain-water volumes are reported separately.
- **Flexible quantities:** enter nutrition per 100 g, 100 ml, one piece, one serving or a named custom unit. Fractional quantities are supported.
- **Food diary:** dated and timed entries, meal labels, notes, editing and deletion.
- **Combinations:** save arbitrary combinations of foods, whether prepared together or simply eaten together. Ingredient amounts use the unit displayed beside each food. The app calculates known nutrients per serving and can add a serving to the diary.
- **Weight tracking:** add, edit and delete measurements; add notes; view a trend chart, latest value, change, average, minimum, maximum and history. Values are stored in kilograms and can be displayed in kg or lb.
- **Advanced analytics:** separate trend charts for protein, fat, carbohydrates and recorded energy. Select 7 days, 30 days, 3 months, 6 months, 1 year or all time. Summaries include average, median, minimum, maximum and recorded-day count.
- **Reminders:** optional local daily reminder for food logging or weight recording, with a 30-minute snooze. Delivery is best-effort while the application is open and is not guaranteed if the browser or operating system suspends it.
- **Inventory:** purchases, adjustments, waste and optional diary-linked consumption deductions. Corrections are appended rather than silently rewriting history.
- **Historical snapshots:** diary entries preserve the nutrient values used when they were recorded. Editing a food later does not rewrite previous entries.
- **Energy plausibility check:** compares declared energy with a detailed estimate that accounts for carbohydrate convention, fibre and alcohol where applicable. It never replaces declared energy.
- **Data portability:** SHA-256-verified JSON backup and restore, plus diary, weight and inventory CSV exports.
- **Localization:** English (US), English (UK), Spanish and French. The interface detects the browser language initially; a manual choice is saved. Food names and notes are not translated.
- **Settings:** language and appearance are separate sections. Appearance supports system, light and dark modes.
- **Offline PWA:** installable application shell with IndexedDB persistence and versioned service-worker caching.

## Deliberate scope limits

- **No barcode lookup.** Foods are entered manually.
- **No cloud synchronization.** All records stay in the browser's local database on the current device.
- No account, remote food catalogue, advertising or analytics service is used by the application.

## Nutrient data model

Each nutrient field is optional and stored independently. A blank value means *unknown*; a recorded 0 means zero. Unknown values are never silently treated as zero.

The approximate macro estimate is:

    energy estimate = protein energy + fat energy + carbohydrate energy + alcohol energy

The estimate uses the appropriate carbohydrate and alcohol factors, including 3.75 kcal/g available carbohydrate and 7 kcal/g ethanol where applicable. It is a plausibility check, not a replacement for declared label energy.

This is a screening comparison, not a substitute for declared label energy. Food-specific energy factors, fibre, polyols, alcohol and label-rounding conventions can cause legitimate differences.

Nutrient values are entered per the food's defined basis quantity. Use 100 for g/ml label data and 1 for a single piece, serving, can or other custom unit. Diary amounts may be fractional.

## Data storage and privacy

- Records are stored in IndexedDB in this browser on this device.
- Clearing browser/site data can erase records. Export backups regularly and keep a separate copy.
- Restoring a backup replaces the current local dataset after confirmation.
- JSON backups include a SHA-256 integrity checksum. A checksum detects accidental modification; it is not encryption.
- Reminders use browser notifications and timers. Browser suspension or closing the app can prevent delivery.

## Run locally

Requires Node.js 20 or newer for the test suite. Serve the repository root over localhost; opening the HTML file directly does not enable service-worker installation.

    npm run check
    npm test

For example, with Python installed:

    python -m http.server 8000

Then open http://localhost:8000.

## Deploy with GitHub Pages

1. Open the repository's **Settings → Pages**.
2. Select **Deploy from a branch**.
3. Choose `main` and the root folder, then save.
4. Open the Pages URL over HTTPS. The service worker and install prompt require a secure context.

The manifest and service-worker paths are relative, so the app can be served from a repository subpath.

## Automated checks

GitHub Actions runs JavaScript syntax checks, unit tests, locale-key parity checks, HTML element-reference checks, manifest validation and service-worker precache asset checks on pushes and pull requests to main.

## Release status

**Current release:** v0.11.0. See CHANGELOG.md for the release history and feature changes.

See CHANGELOG.md for the development history.
