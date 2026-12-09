# Nutrition Tracker

An offline-first, privacy-oriented nutrition and weight diary PWA. The application is independent of Fasting Tracker.

## Principles
- Core use works offline; records remain on the device.
- Nutrient fields are independently optional. An unknown value is never treated as zero.
- Food definitions are reusable; diary entries retain nutrient snapshots so later food edits do not rewrite history.
- Declared energy is preserved and checked against a macro-derived estimate (4 kcal/g protein, 9 kcal/g fat, 4 kcal/g carbohydrate). The estimate is a plausibility check, not a replacement.
- Dates, times, quantities and locale formatting are explicit; user-entered food names and notes are never translated.
- Export and restore are first-class data-integrity features.

## Planned implementation sequence
1. Foundation: PWA shell, IndexedDB, localization, validation, backup/restore and CI.
2. Food library and nutritional engine, including energy plausibility checks and unit conversions.
3. Diary: dated entries, notes, snapshots, meal grouping and editing.
4. Inventory ledger: purchases, consumption, adjustments, waste and optional deduction.
5. Weight records and trend analysis.
6. Statistics, charts, import/export, accessibility and full regression testing.

## Initial scope
The first foundation iteration is deliberately limited. Inventory, recipes, barcode lookup, reminders, advanced charts, meal templates and cloud synchronization are not implemented yet.

## Local development
Requires Node.js 20 or newer.

```sh
npm test
npm run check
```

Open `index.html` through a local static server to test the PWA. Service workers require HTTPS or localhost.

## Data and privacy
Data is stored locally in IndexedDB. There is no account, analytics, advertising, or remote nutrition database. Use the in-app JSON backup regularly. A backup is not a substitute for keeping an independent copy.

## Locales
Initial interface locales: en-US, en-GB, es and fr. The browser locale is detected on first launch; a manual selection is persisted.

## Release status
The repository is under active development. No public release package is declared by this initial commit.
