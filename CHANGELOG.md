## v0.13.4 — reliable backup reminder actions (2026-12-20)

- Add a visible **Dismiss** button beside **Back up now** in the persistent in-app backup reminder. Dismissing hides the reminder for the current local day without recording a backup or changing backup history.
- Keep tapping the native backup notification itself as a one-tap JSON export. Rename its explicit export action to **Back up now** in all supported languages.
- Make the native notification **Dismiss** action also dismiss the in-app reminder without exporting, including when the app must be opened first.
- Retain the native notification actions where supported; provide the two-action in-app fallback because iOS does not consistently expose web-notification action buttons. No database schema or backup-format migration.

## v0.13.3 — duplicate food-name warning (2026-12-17)

- Warn when a new or renamed Food uses a name already present in Saved foods, ignoring case, surrounding/repeated whitespace and Unicode compatibility differences.
- Offer to open the existing food so the user can add a preparation profile, or return to the name field to enter a distinct name.
- Prevent saving a second Food with the same normalized name; editing the matching record itself remains allowed.
- Keep Combinations separate from Food-name checks. No database schema or backup-format migration.

## v0.13.2 — one-tap backup notifications (2026-12-17)

- Add an explicit Export JSON action and a separate Dismiss action to daily and weekly backup notifications.
- Tapping the notification itself now starts the JSON export, just like choosing Export JSON.
- If the app is not open, the notification click opens the PWA with a one-time export request; if the app is already open, the service worker sends the export request to it.
- Add a click-to-export fallback for browsers that do not provide service-worker notification actions.
- Localize the Dismiss action in English (US/UK), Spanish and French. No database schema or backup-format migration.

## v0.13.1 — simpler food consolidation (2026-12-15)

- Give Consolidate foods its own native collapsible section, at the same level as Saved foods, closed by default.
- Replace technical source/target language with Food to remove and Food to keep. Remove the mandatory preparation-name field; the source food name is used automatically for its former default preparation, with duplicate profile names safely disambiguated.
- Show the affected Diary, inventory, Combination ingredient and preparation-profile counts before the final Consolidate foods action. Remove the extra browser confirmation dialog; the explicit final button is the confirmation.
- Clarify that a fresh JSON backup is created before consolidation without claiming that the file is downloaded.
- Preserve the existing compatibility checks, atomic IndexedDB transaction, historical Diary snapshots and reference remapping. No database schema or backup-format migration.

## v0.13.0 — safe duplicate-food consolidation

- Add an explicit consolidation workflow to Saved foods. The user selects the source record and the destination record; matching names never trigger an automatic merge.
- Before enabling consolidation, check that both foods use the same measurement unit, package/portion definitions and beverage properties. Incompatible records are blocked rather than silently losing conversion or beverage data.
- Require a descriptive name for the source food’s former default preparation. Copy all source preparation profiles into the destination as separately identified custom profiles, retaining their reference quantities, nutrient values, portions and yield settings.
- Atomically redirect Diary entries, inventory records and Combination ingredient references, then remove the source food in the same IndexedDB transaction. Keep historical Diary food names and nutrient snapshots unchanged; remap preparation IDs for future edits.
- Preserve source notes and favourites, update local recent-food and last-preparation preferences, and block consolidation while a food editor is open.
- Localize the workflow in English (US), English (UK), Spanish and French. No database schema or backup-format migration.

## v0.12.3 — clearer Diary preparation and quantity defaults

- Label the preparation selector in the Diary simply **Preparation**, while retaining the more descriptive “Preparation to edit” wording in the food-library editor.
- Default Diary amounts to **100** for grams and millilitres, and **1** for portions and other discrete/custom units. Recalculate the suggested amount when the selected food, unit or preparation changes; editing an existing entry keeps its recorded amount.
- Add regression coverage for all Diary quantity-unit defaults. No database schema, existing food, diary record or backup-format migration.
- Refresh the offline shell cache to v82.

## v0.12.2 — visible preparation distinctions

- Show every saved food preparation profile by name in the Saved Foods list, each with its own available nutrient summary and reference quantity/unit.
- Show the selected preparation name alongside the food name when adding or editing a Diary entry, and update that label immediately when the preparation changes.
- Keep one Food record with multiple preparation profiles; no duplicate food records, database schema changes or backup-format migration.
- Refresh the offline shell cache to v81.

## v0.12.1 — robust preparation portion saving

- Ignore completely empty, unused named-portion rows when saving a preparation profile, so they cannot block saving a food or a predefined preparation.
- Generate a missing portion ID when rendering or saving an existing portion record.
- Use an existing portion unit as its display name when older data has no explicit name.
- Keep validation for partially completed portions and invalid quantity conversions; valid existing portion definitions are retained.
- No database schema or backup-format migration.

## v0.12.0 — faster, simpler Diary food entry

- Keep the Add food area visible instead of hiding the main food-entry workflow behind a disclosure.
- Show the most recently logged foods as direct-selection buttons, followed by saved Favourites not already shown in Recent foods.
- Use one search field for the full food library and combinations; remove the Diary category filter from the ordinary entry flow while retaining category filters elsewhere.
- Remember the last selected preparation profile per food, without carrying forward the previous amount. New food entries start with Amount 1.
- Preserve the selected Diary date, current local time, meal default, preparation-specific nutrition snapshots, inventory handling and offline/local-only storage.
- No IndexedDB schema, diary record or backup-format migration. Refresh the offline shell cache to v79.

## v0.11.3 — visible nutrition in the Saved Foods list

- Show the default preparation profile's available protein, fat, carbohydrate, fibre and declared energy values directly beneath each saved food name, together with the nutritional reference quantity and unit.
- Use the profile's own nutrient data and reference basis, rather than relying on potentially stale top-level food fields.
- Keep the detailed validation, package information and notes available under View details.
- Localize the empty-nutrition message in English (US), English (UK), Spanish and French. No database or backup-format migration.
- Refresh the offline shell cache to v78.

## v0.11.2 — reliable system appearance detection

- Resolve the selected System theme explicitly from the device dark-mode preference, rather than relying solely on CSS media-query matching.
- Listen for system appearance changes while the app is open and update the app theme immediately.
- Synchronize the browser theme colour with the resolved light or dark appearance. Preserve the user's System/Light/Dark preference; no database or backup-format migration.
- Refresh the offline shell cache to v77.

## v0.11.1 — startup locale initialisation fix

- Fix a startup failure caused by the locale renderer querying an obsolete/missing preparation-profile label. Missing optional translated elements are now safely skipped.
- Add regression coverage verifying all translated element IDs exist and locale rendering guards against missing optional elements.
- Preserve the existing IndexedDB database and all stored records; no database or backup-format migration.
- Refresh the offline shell cache to v76.

## v0.11.0 — tile-based preparation management

- Replace preparation-profile dropdown selection with accessible, responsive tiles. Saved profiles are visually distinct from suggested preparations.
- Move suggested preparation choices behind one “Add preparation” action. Selecting a suggestion creates and activates a new profile immediately.
- Add custom preparation descriptions without requiring a preset. New profiles always start with blank nutrition values; no values are copied or inferred.
- Keep the default profile protected, retain independent nutrition values, and preserve the existing profile data model and historical diary snapshots.
- Move default-profile recovery into advanced settings and keep deletion contextual to the selected custom profile.
- Localize the new controls and guidance in English (US), English (UK), Spanish and French. No database or backup-format migration.

## v0.10.19 — preparation profile workflow

- Update a custom profile's name immediately when its suggested preparation is changed; applying the preset also updates its preparation description. The protected default profile retains its fixed identity.
- Remove the one-pending-profile restriction. Users can create multiple preparation profiles, switch between them, enter independent nutritional values, and save the food once.
- Keep new profiles' nutrition values blank until the user enters verified data; retain all profiles as drafts until the food is saved.
- Clarify the multi-profile workflow in English (US), English (UK), Spanish and French. No database or backup-format migration.

## v0.10.16 — clearer nutrient entry and persistent backup reminder (2026-12-14)

- Display a fixed “g” suffix beside Protein, Fat, Carbohydrates and Fibre inputs; keep units out of the numeric values.
- Replace the white-sugar example with a direct food-quantity example and retain the EU/US fibre convention explanation in all four locales.
- Add a persistent Diary-screen backup reminder when meaningful records exist and the seven-day backup interval is due. It offers a one-tap JSON export and disappears after export.
- Follow the Fasting Tracker policy: no reminder on an empty installation; the seven-day interval begins from the later of the first meaningful data date or the last external backup.
- Show the last external backup and next reminder date in Settings. Existing daily and weekly notification preferences remain intact; backup notifications are suppressed while there is no user data.
- No database schema or backup-format changes; preserve all existing records and export compatibility.

## v0.10.15 — safer preparation profile management (2026-12-13)

- Protect the default preparation profile's identity: its name is read-only, cannot be deleted, and is restored to the canonical localized default name when an existing food is edited and saved. Its nutrient values and preparation details remain editable.
- Applying a preparation preset no longer renames the default profile.
- Clarify the add flow: the first action opens a new preparation draft and changes the button to “Add this profile”; confirming adds it to the profile list. The new profile remains selected and active.
- Prevent switching profiles or saving the food while a new profile is awaiting confirmation.
- Localize the updated workflow and default-profile guidance in English (US/UK), Spanish and French.
- No database migration; existing diary entries and historical nutrition snapshots are preserved.

## v0.10.14 — explicit nutrient units and impossible-mass validation (2026-12-13)

- Label Protein, Fat, Carbohydrates and Fibre with their expected unit, grams (g), and clarify that all nutrient values are entered per the nutrition-basis quantity shown in the form.
- Add a white-sugar example to prevent confusing 400 kcal with 400 g of carbohydrate: 100 g of white sugar contains 100 g of carbohydrate.
- Validate the combined mass of known macronutrients against gram-based reference quantities, allowing a 1% rounding margin. EU fibre is counted separately; US fibre is not double-counted because it is already included in total carbohydrate. Volume and discrete-unit references are not subjected to an inappropriate gram-to-millilitre assumption.
- Apply the same validation to every preparation profile and imported/restored food record. Invalid values are blocked before saving, with localized guidance and live form feedback.
- Suppress the energy estimate while the nutrient mass is physically inconsistent, preventing implausible values from entering Diary totals.
- Add regression tests for white sugar, EU/US fibre conventions, preparation profiles, translations and UI validation. No database migration or changes to existing saved records; refresh offline cache.

## v0.10.13 — correct energy completeness and comparison tolerance (2026-12-13)

- Treat explicitly entered zero values as known nutrient data and count a complete calculated energy estimate as satisfying the energy field in the Food form.
- Prevent the misleading "Nutrition data incomplete (3/4)" warning when protein, fat and carbohydrate are known and energy can be calculated.
- Retain the general 4/9/4/2/7 estimate, but widen the consistency review tolerance from 5% to 7.5% (or 10 kcal, whichever is greater) to accommodate food-specific Atwater factors and rounded reference data. White sugar at 100 g therefore estimates to 400 kcal and is considered consistent with the cited 375 kcal reference.
- Add regression coverage for white sugar, zero-valued macros, estimated-energy completeness and 100 g scaling.
- No database migration or changes to existing saved records; refresh offline cache.

## v0.10.12 — energy estimates and consistency checks (2026-12-13)

- Show a live calculated energy reference beside Declared energy, using protein, fat, carbohydrate, fibre and ethanol energy (4/9/4/2/7 kcal per gram).
- Respect EU available-carbohydrate and US total-carbohydrate conventions; do not double-count fibre or estimate US-label energy when fibre is unknown.
- Compare declared and calculated energy using the greater of 10 kcal or 5% as a practical review threshold. Keep the declared value unchanged and show a warning for material differences.
- When declared energy is blank and the estimate has sufficient data, use the estimate in Diary, Combination and Analytics totals while marking it as estimated. Keep declared and estimated values distinct in saved Food definitions and snapshots.
- Include ethanol energy from configured beverage volume and ABV; localize the new guidance in all four supported languages.
- Preserve existing records and historical snapshots; no database migration. Refresh the offline cache and add regression tests.

## v0.10.11

- Fix the Package information disclosure title: it referenced a non-existent translation key and could display the raw key name instead of translated text.
- Clarify preparation management labels and guidance in English (US/UK), Spanish and French. The default preparation is explicitly described as the Diary fallback.
- Make “Add another preparation” use the currently selected food-specific suggestion when one is selected; otherwise it creates a clearly named blank preparation. Nutrient values remain blank by design and must be entered for the new preparation.
- Rename the removal action to “Delete selected preparation”; retain protection for the default profile and profiles already used by Diary entries or saved Combinations.
- Preserve all existing food records and historical nutrition snapshots; refresh the offline cache and add regression tests.

## v0.10.10

- Simplify the Food editor by keeping the food identity, reference quantity and core nutrition fields in the primary view; move preparation profiles, package metadata and beverage properties into separate advanced disclosures.
- Add an immediate completeness indicator for protein, fat, carbohydrate and energy values, clearly distinguishing incomplete nutrition data from known zero values.
- Change the old “Add as new profile” preset action to apply the selected preset to the current profile instead of silently creating a blank-nutrient profile.
- Preserve all existing records and historical diary snapshots; no database migration or data deletion.
- Localize the new nutrition status in English (US/UK), Spanish and French; refresh the offline shell cache and add regression coverage.

## v0.10.9 — multilingual, category-aware preparation presets (2026-12-13)

- Match curated preparation presets against English, Spanish and French food names, including accents and multi-word aliases.
- Require the expected food category to reduce false-positive suggestions.
- Expand the catalogue to banana, orange, avocado, carrot, cucumber, onion, garlic, broccoli, cauliflower and shrimp, while retaining existing apple, potato, chicken, fish, egg, almond and pea presets.
- Add explicit tests for localized names, accents, category boundaries and unknown foods.
- Keep presets descriptive only: they never assign nutrient values or infer edible yield.
- Refresh the offline application shell and release metadata.

## v0.10.8 — food-aware preparation presets (2026-12-13)

- Add food-specific preparation presets for common fruit, potato, chicken, fish, egg, almond and pea preparation states.
- Allow a preset to be applied to the current profile or added as a separate profile; preserve independent profile selection in Diary and Combinations.
- Store structured preparation metadata rather than relying only on a free-text label.
- Leave nutrient values blank on newly added profiles and never infer edible-yield percentages or nutritional changes from a preset.
- Warn before applying a preset to a profile that already contains nutrient values; existing values are not silently changed.
- Localize preset names, controls and guidance in English (US/UK), Spanish and French.
- Precache the preparation module and refresh the offline shell cache; add regression tests.

## v0.10.7 — separate alcohol summary and surface preparation profiles (2026-12-13)

- Separate ethanol and alcohol-energy metrics from the hydration summary so hydration remains a compact three-metric row.
- Give alcohol metrics their own responsive two-column section with wrapping labels and values.
- Move Preparation profiles directly below the Food base quantity, before nutrient entry, and give the section a clear border and legend styling.
- Add regression tests for separate summaries, preparation-profile placement and all supported translations.
- Refresh the offline shell cache.

## v0.10.6 — beverage volume defaults and conversion guidance (2026-12-12)

- Rename the field to **Beverage volume per unit (ml)** and explain the conversion in all supported languages.
- Default the conversion to **1 ml per unit only when the Food base unit is ml**.
- Leave the conversion blank for grams, pieces, servings and custom units; require an explicit value before saving a Food marked as a beverage.
- Track automatically inserted defaults separately from user-entered values, clearing only an untouched automatic default when changing away from ml.
- Add regression coverage and refresh the offline shell cache.

## v0.10.5 — Beverage food category and food-save fix (2026-12-12)

- Add a dedicated Beverages category to the food library in English (US/UK), Spanish and French, including category filtering and sorting.
- Fix a temporal-dead-zone error in the food save handler by calculating the entered energy value before assigning it to the active default preparation.
- Preserve alcohol ABV validation and ethanol-derived energy calculations; a 40% ABV spirit can now be saved as a Food with beverage properties.
- Increment the offline shell cache so installed PWAs receive the updated application files.

## v0.10.4 — Clear selection states and countdown Undo (2026-12-12)

- Increase contrast and visual weight for selected Water, Tea and Coffee buttons and selected volume shortcuts, with a visible keyboard-focus indicator and dark-mode colours.
- Add an eight-second live countdown to the beverage Undo action; expire the Undo affordance automatically without affecting the saved record.
- Reset the countdown safely when another beverage is saved or an edit is made; prevent an older Undo timer from targeting a newer record.
- Preserve the IndexedDB schema and existing records.

## v0.10.3 — Simplified beverage entry (2026-12-12)

- Replace the three-step beverage wizard with one always-visible entry panel containing Water, Tea and Coffee selectors, volume input, common-volume shortcuts, editable time and one Save action.
- Keep the three beverage selectors on one horizontal row with equal widths and a clear selected state.
- Use the selected Diary date for every new direct beverage record; changing the Diary date before saving changes the date assigned to that new record.
- When editing an existing beverage, preserve its original record date and allow its time, type and volume to be edited.
- Retain the eight-second Undo for new beverage records; selecting a volume shortcut never saves automatically.
- Preserve the IndexedDB schema, historical records, beverage calculations and summary tiles.

## v0.10.2 — Compact Diary beverage tiles (2026-12-12)

- Keep the total beverage, non-alcoholic beverage and plain-water tiles on one horizontal line, with equal flexible widths.
- Hide beverage volume tiles when no beverage records exist or a particular calculated value is unavailable; preserve meaningful zero values when beverage records do exist.
- Hide the empty summary row when it has neither volume tiles nor a configured hydration target.
- No changes to the data model, stored records or nutrient calculations.

## v0.10.1 — Diary beverage entry refinement (2026-12-12)\n\n- Add compact total beverage, non-alcoholic beverage and plain-water summaries directly beneath the four primary Diary nutrient tiles.\n- Replace the direct beverage dropdown with a three-stage Water/Tea/Coffee button flow: choose beverage, enter volume using shortcuts or numeric input, then confirm an editable local date and time.\n- Return to the beverage buttons after saving and provide a short-lived Undo action for new entries.\n- Remove Milk and Other from new direct beverage choices; milk and other drinks with nutritional values remain Foods with beverage properties. Existing historical beverage records remain intact and editable.\n- Preserve the IndexedDB schema and existing fluid records; refresh the offline shell cache and add regression coverage.\n\n## v0.10.0 — preparation, beverage and consumption foundation (2026-12-12)

- Add optional preparation profiles to Food definitions, with independent nutrient compositions and EU/US carbohydrate conventions.
- Add preparation selection to Diary entries and individual Combination ingredients; preserve the selected profile and calculation snapshot in historical records.
- Add profile-specific named portion variants (for example, small/large eggs and individual almonds) with explicit edible-quantity conversions.
- Add optional gross-to-edible yield configuration for gram-based profiles. Diary users must explicitly select gross weight; those entries are marked estimated, and inventory deduction uses the gross stock quantity.
- Capture each ingredient's preparation and nutrient snapshot when logging a Combination serving.
- Extend diary, food and Combination CSV exports with preparation-profile, yield-estimate and snapshot provenance.
- Add optional beverage properties to Foods, including volume conversion per Food unit and ABV; calculate ethanol mass and alcohol energy separately from declared nutrition energy.
- Aggregate direct beverage records, beverage Food entries and finished Combination beverages in one summary. Total beverage volume includes alcohol; the optional hydration target uses non-alcoholic beverage volume.
- Add plain water, tea and coffee components to Combinations so additions such as milk, honey and sugar can be counted in one event. Require an explicit finished beverage volume; never infer it by summing ingredient volumes.
- Preserve the existing `entries` and `fluids` stores during this staged logical unification; no destructive database migration is part of this increment.
- Protect preparation profiles referenced by Diary records or saved Combinations from deletion.
- Preserve v0.9.0 Food records and package conversions through an implicit legacy preparation profile; no IndexedDB schema migration is required for this increment.
- Add domain validation and tests for profile-specific nutrient scaling, named portion conversions, explicit gross-to-edible yield estimates and historical snapshots.
- Keep IndexedDB schema v4 and retain the existing entries and fluids stores; the new unified beverage calculations are a logical layer, avoiding a destructive data migration.

## v0.9.0 — nutrition foundation

- Add fibre as an optional nutrient through food definitions, combination calculations, diary totals, analytics and CSV diary export. Unknown remains distinct from zero.
- Add separate fluid records for water, tea, coffee, milk and other beverages, with timestamp, volume, note, daily total and plain-water total.
- Add an optional user-defined daily fluid target, unset by default.
- Upgrade IndexedDB schema from v3 to v4 additively, adding fluid and settings stores; retain support for v2/v3 JSON backup restore.
- Add separate CSV exports for diary entries, food catalogue, combinations/ingredients, fluids, weight and inventory; preserve declared carbohydrate convention separately from normalized available carbohydrate.
- Add localized controls and contextual explanations for English (US/UK), Spanish and French.
- Refresh offline shell cache to v54.
- CI passed: 116 automated tests, 0 failures; GitHub Pages build and deployment succeeded.

## v0.8.23 — recover missed daily JSON backup reminders

- On startup and foreground return, check the most recent scheduled daily reminder occurrence, including the previous local calendar day when the app was closed at reminder time.
- Show one catch-up reminder if the most recent due day has neither a successful JSON export nor an already-shown reminder. Do not duplicate a catch-up notification later on the same day; schedule the next normal reminder as usual.
- Add date-boundary regression tests. No database schema, stored nutrition records, backup format or calculations change.
- Refresh the offline shell cache to v52.

## v0.8.22 — collapsible saved libraries

- Make Saved foods and Saved combinations independent, keyboard-accessible collapsible sections using native disclosure controls. Both sections start collapsed to keep the library pages compact; their search, filters, sorting, favourites and records remain intact when expanded.
- Bump the offline shell cache to v51. No IndexedDB schema, record, calculation or backup-format changes.

## v0.8.21 — searchable libraries, favourites and update version clarity

- Show the detected waiting service worker version in the update-ready notice and its header action; obtain the version directly from the waiting worker rather than assuming it matches the running app.
- Add a Saved Combinations heading and dedicated search, favourites filter and favourites-first/name sorting.
- Improve the Foods library with search, category and favourites filters, favourites-first/name/category/recent-use sorting, and collapsible record details to keep long lists compact.
- Add favourite controls for both foods and combinations. Store favourite state on the IndexedDB records so it survives restarts, JSON backup and restore; migrate existing food favourites from the previous local preference.
- Keep existing diary and combination ingredient pickers favourite-aware. No database schema change; existing record and backup formats remain compatible.

## v0.8.20 — diagnostic display and automatic update detection

- Keep read-only inspection output hidden by default and expose it through a View inspection results link. Keep Copy diagnostic results as a separate, always-visible action.
- Automatically check for service-worker updates at launch, when the app returns to the foreground or online, when the user returns to Diary, and every six hours while the app is visible. Throttle overlapping foreground checks; keep update installation under explicit user control and retain the backup safeguard.
- Automatically dismiss the successful-update confirmation after 10 seconds.
- Read the legacy update marker from the current offline shell cache (v49).
- No IndexedDB schema, record, calculation or backup-format changes.

## v0.8.19 — Combinations navigation icon refinement

- Redraw the Combinations navigation icon as three clearly separated, downward-widening trapezoids. Each layer has a shorter upper edge and a longer lower edge to distinguish it from a rhombus or parallelogram.
- Bump the offline shell cache to v48. No IndexedDB schema, record, calculation or backup-format changes.

## v0.8.18 — legacy update confirmation compatibility

- Add a one-time Cache Storage marker when a new service worker replaces an already active worker. The new app consumes this marker and confirms the installed version even when the previous app release did not yet persist update intent.
- Preserve automatic activation only for a first-ever service-worker installation; subsequent releases wait for the user to approve installation.
- Bump offline shell cache to v47. No IndexedDB schema, record, calculation or backup-format changes.

## v0.8.17 — update awareness and backup safeguard

- Add an in-app **Update available** action beside the version and Share app controls, mirrored by the Application information update action.
- Keep new service workers waiting for explicit user approval; do not activate or reload automatically. Both update actions use the same installation flow.
- Before installing, check whether the last recorded JSON backup is missing or older than seven days. If stale, offer Export backup, Install without backup (with a second confirmation), or Cancel. After export starts, require the user to confirm the file was saved before installation; do not mark the backup complete merely because the download was initiated.
- Persist the pre-update version across the reload and report successful installation or an incomplete update on the first page and in Application information.
- Replace the Library icon with a clearly open-book outline and the Combinations icon with distinct stacked trapezoids.
- Bump offline shell cache to v46. No IndexedDB schema, record, calculation or backup-format changes.

## v0.8.16 — terminology and navigation clarity

- Replace the user-facing **Recipes** label with **Combinations** throughout the interface. Use **Ingredients** for the foods selected inside a combination; retain **Foods** for individual food records, including foods eaten on their own.
- Update English (US/UK), Spanish and French labels, search prompts, empty states, diary notes and safety messages. Keep internal database stores, record identifiers, backup structure and calculations unchanged.
- Add small, consistent line icons to primary and secondary navigation only. Preserve text labels, keyboard/touch targets, VoiceOver names, theme contrast and responsive layout; avoid decorative icons on routine form controls.
- Bump offline shell cache to v45. No IndexedDB schema changes or stored-record mutations.

## v0.8.15 — first-update transition fix

- Fix the upgrade path from v0.8.13: that release has no in-app update controls, so it cannot approve a waiting v0.8.14 service worker. This transitional release activates after its shell has been cached, then reloads into the version with update controls.
- Keep the in-app **Update now** workflow in place for subsequent releases; future service-worker updates can wait for user confirmation once v0.8.15 is active.
- Bump offline cache to v44. No IndexedDB schema changes or data mutations.

## v0.8.14 — in-app update controls

- Add a manual update check and an explicit **Update now** action in Settings → Application information.
- Detect a waiting service worker, explain download/check/install states, and activate it only after the user selects Update now. Reload automatically after the new worker takes control.
- Localize update status and controls in English (US/UK), Spanish and French.
- Add a service-worker message handler for explicit activation; update offline cache to v43.
- No IndexedDB schema changes or data mutations.

## v0.8.13 — backup filename and chart navigation polish

- Give every JSON backup export a timestamped filename with an additional unique identifier, preventing repeated exports from sharing the same filename. Keep the JSON structure and restore compatibility unchanged.
- Disable text selection and the iOS touch callout on chart Older/Newer navigation buttons, preventing accidental label selection while preserving button activation and keyboard accessibility.
- Add regression coverage and refresh the offline cache. No IndexedDB schema or stored records are changed.

## v0.8.12 — weekly reminder startup fix

- Remove a stale reference to the undefined `initialized` variable from the weekly backup reminder scheduler. When notification permission was granted and the configured weekly reminder time had already passed, this reference could throw during startup finalization.
- Preserve overdue-reminder behavior: notify on app startup when the scheduled occurrence has passed, the last successful backup is older than seven days, and that occurrence has not already been shown. A fresh backup or an already-shown reminder continues to suppress the notification.
- Add regression coverage for the overdue weekly reminder path, keep all database records and schema untouched, and refresh the offline cache.

## v0.8.11 — startup repair

- Restore the missing `loadReminder()` function used during application startup and when the interface language changes. Read the existing local reminder preference and populate its enabled state, reminder type and time without overwriting saved settings.
- Show the appropriate notification-permission status and safely fall back to default values if the stored preference is absent or malformed.
- Prevent the startup exception from blocking the initial IndexedDB refresh, so existing foods, recipes, diary entries, inventory and weight records load into the interface again.
- Add a regression test that verifies reminder settings are loaded before the initial data refresh; update the application version and offline cache.

## v0.8.10 — diagnostic patch (not a routine feature release)

- Extend the in-app read-only diagnostic with a direct test of the same `readAll()` function used by normal application startup, reporting record counts without exposing record contents.
- Capture uncaught JavaScript errors and unhandled promise rejections, and report the last startup stage reached. Track refresh progress through database read, in-memory assignment and rendering.
- Keep all diagnostic operations read-only; do not modify, migrate, clear, restore or export any records.
- Refresh the offline cache and add regression checks for startup instrumentation and direct read diagnostics.

## v0.8.8 — diagnostic build (not a routine feature release)\n\n- Add an in-app, read-only storage inspection action under More → Data & backup. It reports the database opened by the current app instance, launch mode, schema version, object stores and record counts.\n- List database names already visible to the current storage context when the browser supports that API; never open or create additional databases.\n- Do not read record contents, write records, clear stores, change backups or alter the database schema.\n- Refresh the offline service-worker shell and add regression checks for the diagnostic's read-only transaction and UI entry point.\n\n## v0.8.7 — development patch (not yet released)

- Keep the daily JSON backup reminder enabled by default for new or unconfigured installations, while preserving any saved user preference.
- Add an independently configurable weekly backup freshness check, enabled by default for Saturday at 10:00. It only notifies when the last successful JSON export is more than seven days old.
- Record exact JSON export timestamps while retaining compatibility with the earlier export-date marker. Exporting a backup suppresses the daily reminder for that local day and refreshes the weekly freshness window.
- Provide independent 30-minute snoozes, configurable weekday/time, overdue checks on app return, and localized controls/messages in all four supported languages.
- Keep notification delivery explicitly best-effort when the app is not running; refresh the offline cache and add scheduling regression tests.

## v0.8.6 — development patch (not yet released)

- Add a separate daily JSON backup reminder, independent of the existing food-diary and weight reminders, with a default time of 20:00 and an adjustable schedule.
- Provide an Export JSON action from the backup notification where notification actions are supported, plus a 30-minute snooze while the app remains open.
- Mark the day complete after a JSON backup is exported; suppress further backup reminders that day and resume the next day.
- Keep reminder settings and completion state local to the device; preserve the existing diary/weight reminder configuration and all stored nutrition records.
- Localize the new controls and messages in all four languages, refresh the offline cache, and add regression coverage.

## v0.8.5 — development patch (not yet released)

- Use a true elapsed-time horizontal axis for Weight and all Analytics metric charts. Missing dates occupy proportional gaps; no synthetic points or interpolated values are created.
- Preserve exact observation timestamps for Weight positioning while date-only nutrition and average series remain calendar-date based. Older/Newer continues to move between actual points only.
- Treat a daily nutrient total as unknown when any diary entry that day lacks that nutrient. Explicit zero remains a valid recorded value; unknown values are excluded from metric-specific graphs and averages rather than silently undercounted.
- Add regression tests for incomplete daily nutrient totals, explicit zero values, irregular date spacing and timestamp-based Weight spacing; refresh the offline cache.

## v0.8.4 — development patch (not yet released)

- Change Weight and Analytics **Older / Newer** controls from horizontal page scrolling to point-by-point selection. Each click selects exactly one adjacent observation, updates the selected-point highlight, and displays its value and date/time or averaging period.
- Start at the newest point; disable Older/Newer at the oldest/newest boundaries. Keep the selected point visible with only the minimum viewport adjustment needed, rather than shifting by a whole graph page.
- Support keyboard left/right navigation between points and retain direct point selection by touch or mouse.
- Show the recorded local date/time for Weight observations when a timestamp is available. Date-only nutrition observations and computed averages remain date/period based; no artificial time is assigned.
- Refresh the service-worker cache and add regression coverage.

## v0.8.3 — development patch (not yet released)

- Add a **Share app** action in the always-visible header. It shares the canonical public application URL through the device's native share sheet when available.
- Fall back to copying the application URL to the clipboard on browsers without native sharing; provide localized status feedback and leave diary/backup data out of the shared content.
- Correct the static version labels in the HTML shell so the initial display agrees with the runtime version.
- Refresh the offline service-worker cache and add regression coverage for sharing, localization and version consistency.

# Changelog

## v0.8.2 — development patch (not yet released)

- Fix graph navigation by removing the nested horizontal-scroll container from Weight, sizing the SVG from the visible viewport, and moving Older/Newer by a clamped direct scroll offset. Keep one dedicated horizontal viewport per graph and preserve its position across redraws.
- Add consistent graph modes to Weight and Analytics: **Daily** retains raw values; **Rolling average** calculates trailing 7-day, 30-day, 3-month, 6-month or 1-year averages using only actual measurements/recorded days; **Calendar average** groups observations into calendar weeks, months, quarters, half-years or years. No interpolation or zero-filling is used. Weight rolling averages extend through the current local day only while at least one actual measurement remains in the trailing window.
- Show contributing measurement/recorded-day counts when an average point is selected. Synchronize and persist graph mode and period choices across Weight and Analytics.
- Increase Diary previous/next date controls to at least 44 × 44 px, with a larger date field and clearer spacing.
- Set the document canvas and body to the selected light/dark/system background with full-viewport minimum height, preventing a light strip below short sections in dark mode.
- Add regression tests for scrolling, average calculations, period grouping, shared graph controls, touch targets and themed viewport backgrounds; refresh the offline cache.

## v0.8.1 — development patch (not yet released)

- Move the food selector, amount/unit controls and Add/Cancel actions into the collapsed Diary **Find or add food or recipes** disclosure. Keep it open while a food is selected so the user can enter the amount; open it automatically when editing an entry.
- Increase chart Older/Newer controls to a minimum 44 px touch height with clearer spacing and larger labels.
- Use the device's IANA time zone for new local date/time entries. Save the event instant, IANA time-zone identifier and UTC offset alongside the existing local date/time fields for Diary, Inventory, Weight and recipe quick-logs; retain the existing date/time fields for backward compatibility.
- Use UTC arithmetic when converting instants to local date/time fields, avoiding setter-induced errors around daylight-saving transitions. Reject nonexistent local wall times during the spring transition instead of silently shifting the event. For repeated autumn times, use the browser's standard earlier-occurrence disambiguation and retain the chosen UTC offset.
- Display the current device time zone in Settings, refresh reminder scheduling when the app returns to the foreground or the device time zone/date changes, and use stored local dates rather than UTC date slices for weight chart grouping. Weight history displays and edits retain the time zone/UTC offset recorded with each measurement. Diary, Weight and Inventory CSV exports include the recorded instant, IANA zone and UTC offset where available.
- Do not rewrite existing diary dates or historical records when the device time zone changes. Add regression tests for Sofia's daylight-saving transitions, local offsets, diary disclosure layout and chart touch targets; refresh the offline cache.

## v0.8.0 — development feature release (not yet released)

- Collapse Diary food/recipe search and category filters behind a clear disclosure control while keeping the selected food, amount and Add action visible; close the filter panel after choosing a food.
- Give daily Protein, Fat, Carbohydrate and Energy summaries stable, distinct colours, with letter labels retained for clarity and accessible names.
- Move Today into the Diary date-control group beneath the selected date, so it reads as a contextual shortcut rather than a fourth navigation button.
- Add weekly, monthly, quarterly, half-yearly and yearly average period totals in Analytics, alongside existing daily totals and daily averages. Use calendar periods, include partial first/last periods in the selected range, exclude missing nutrient values rather than treating them as zero, and show the number of contributing periods per metric.
- Render Analytics charts after their cards enter the document so chart sizing and Older/Newer point navigation use the actual available width. Preserve selectable points and existing horizontal scrolling.
- Localize the new controls and period labels in all supported languages; add period aggregation and UI regression tests.


## v0.7.2 — development patch (not yet released)

- Keep chart axes, plotted values and date labels within a complete chart viewport while retaining horizontal history navigation.
- Make every data point selectable by touch, mouse or keyboard. Show its exact date, value and unit in a live detail line, using a larger invisible hit target for reliable phone interaction.
- Place the selected Diary date between Previous and Next arrows. Move Today to a secondary position and show a compact four-column daily macro/energy summary directly below the date controls.
- Localize point-selection guidance and abbreviated Diary metric labels; add regression tests for chart selection and Diary layout.


## v0.7.1 — development patch (not yet released)

- Reduce Weight and nutrition graph height, line weight, point size and label size to a compact mobile-friendly presentation.
- Add explicit Older and Newer controls to every graph, with a live date range showing the visible historical segment; retain horizontal touch scrolling and scroll position.
- Add Previous day, Next day and Today controls to Diary; keep the date picker and selected time-of-day intact when moving between dates.
- Localize the new navigation controls in all supported languages and add regression tests.


## v0.7.0 — development milestone (not yet released)

- Reorganize navigation into four primary areas: Diary, Library, Progress and More, with contextual sub-navigation for related sections.
- Reduce visual density with collapsed recipe, inventory and weight-entry forms, plus a compact Diary form whose less-frequent fields are grouped under More details.
- Make Diary food search filter both ordinary foods and saved recipes; retain separate Food and Recipe groups so large recipe collections remain searchable.
- Replace chart pagination with horizontally scrollable full-history charts. Charts open at the newest edge, support touch swiping on mobile, retain scroll position on redraw, and use a shared density preference (4, 8, 12, 26, 52 or All points visible).
- Keep chart range selection, metric visibility, stored nutrition data and existing diary records intact; localize the new interface and add regression coverage.


## v0.6.0 — development milestone (not yet released)

- Add searchable food pickers with category filtering for the Diary, Inventory and recipe ingredient editor; favourite foods are prioritised and recently logged foods are surfaced near the top.
- Add a unified nutrition overview with period totals, daily averages and recorded-day counts for protein, fat, carbohydrates and energy, retaining separate units rather than mixing grams and kcal on a shared axis.
- Add independent metric visibility preferences in Settings. Hidden charts do not delete, suppress or stop calculating underlying nutrition data.
- Localize the new controls and preferences, retain choices locally, refresh the offline cache, and add regression coverage.

## v0.5.13 — development patch (not yet released)

- Increase chart endpoint values from 12 to 22 SVG units and date labels from 11 to 18 units, with stronger label weight and additional chart height for improved readability on mobile and desktop.
- Retain responsive chart sizing, existing data ranges, tooltips, and pagination; no chart data or calculations are changed.
- Include the v0.5.12 direct recipe-to-Diary selector correction in this deployment, with saved recipes grouped separately from ordinary foods.
- Refresh the offline service-worker cache and add regression coverage for chart label sizing.

## v0.5.12 — development patch (not yet released)

- Add saved recipes directly to the Diary food selector in a separate Recipes group; selecting one uses its current per-serving nutrient calculation without requiring a duplicate food-library record.
- Log and edit recipe diary entries using stable recipe identifiers and immutable nutrient snapshots; retain compatibility with earlier diary entries that referenced generated recipe food records.
- Disable inventory deduction for recipe servings because a serving is not a stock item; ingredient stock tracking remains separate.
- Keep generated legacy recipe records out of ordinary food and inventory lists, and refresh the offline cache.
- Add regression coverage for recipe selection, diary saving/editing, legacy entries and serving snapshots.

## v0.5.11 — development patch (not yet released)

- Make every saved recipe available as a selectable item in the diary food list as soon as the recipe is saved; keep its calculated per-serving nutrients synchronized when the recipe is edited.
- Preserve historical diary nutrition snapshots when a recipe changes. Recipe-generated food records are managed through the recipe editor while the recipe exists, avoiding accidental duplicate or conflicting edits in the food library.
- Set quantity defaults from each food’s reference basis: the configured base quantity for its own unit (for example, 100 g, 250 ml or 3 pieces), 100 when switching to grams/millilitres, and 1 for another discrete unit. The amount remains editable.
- Apply the same measurement-aware defaults to recipe ingredients, update defaults when food/unit selection changes, and preserve quantities when editing existing diary entries or recipes.
- Refresh the offline service-worker cache and add regression coverage for recipe-to-diary integration and unit-sensitive quantity defaults.

## v0.5.10 — development patch (not yet released)

- Require two separate confirmations before deleting a saved food, recipe, diary entry, weight measurement or an ingredient row in the recipe editor.
- Check whether a food is in use before presenting the deletion prompts; records referenced by diary, inventory or recipes remain protected.
- Require a second confirmation before restoring a backup, because restoration replaces all current application data.
- Localize the additional confirmation messages in English (US), English (UK), Spanish and French; refresh the offline cache and add regression coverage.


## v0.5.9 — development patch (not yet released)

- Add a **Duplicate** action to every saved food. It opens a new food record pre-filled with the original food’s category, nutrient values, energy unit, notes, base unit and package/portion details.
- Give the copy a new independent ID and a clearly marked editable name; saving it does not change the original food or its diary, inventory or recipe references.
- Support separate package sizes for the same food (for example, 100 g and 350 g sour cream) while retaining the same nutritional values per reference quantity.
- Localize the duplicate controls in all four supported languages, refresh the offline service-worker cache and add regression coverage.


## v0.5.8 — development patch (not yet released)

- Refresh food choices in recipe ingredient dropdowns whenever the food library is reloaded, including after a new food is saved.
- Preserve existing food selections and quantity units while rebuilding the dropdowns; clear only selections whose food no longer exists.
- Bump the offline service-worker cache and add a regression test for live recipe-dropdown refresh.

## v0.5.7 — development patch (not yet released)

- Give the recipe ingredient food selector an explicit, responsive width so its “Select a food” prompt and food names remain readable.
- Default new recipe ingredient quantities to **100** for grams or millilitres and **1** for piece, serving, and other discrete/custom units. Update the default when the selected food or unit changes, while preserving saved ingredient quantities when editing a recipe.
- Refresh the offline service-worker cache and add regression coverage for selector sizing and unit-sensitive quantity defaults.

## v0.5.6 — development patch (not yet released)

- Explicitly check for service-worker updates on app startup with HTTP cache bypass for the worker script.
- Reload the app once the updated service worker takes control, so the visible interface and version change together.
- Bump the offline shell cache and add regression coverage for update detection and controller-change reloads.

## v0.5.5 — development patch (not yet released)

- Hide the package-unit and portion-unit example placeholders as soon as the corresponding field receives focus, without changing or pre-filling either field. The placeholder reappears if the field is still empty when focus leaves it.
- Refresh the offline service-worker cache and add a regression check for the focus behaviour.

## v0.5.4 — development patch (not yet released)

- Clarify package-unit and portion-unit placeholders as examples (“For example, can” and “For example, fish”).
- Localize both example hints for all four supported interface languages.
- Keep the inputs genuinely empty; placeholders disappear naturally when the user types and are never saved as field values.
- Refresh the offline service-worker cache and add regression coverage.

## v0.5.3 — development patch (not yet released)

- Build the food-category selector from one canonical list of all 11 categories instead of relying on the static HTML options.
- Rebuild and translate the complete selector whenever the interface language changes; preserve the selected category when editing a saved food.
- Expand regression checks to verify every category translation in all four supported languages and confirm the selector's complete category list.
- Refresh the offline service-worker cache.

## v0.5.2 — development patch (not yet released)

- Add a food-category selector with translated categories for vegetables, fruit, meat, fish and seafood, dairy, eggs, fats and oils, nuts and seeds, grains and legumes, prepared foods, and other.
- Keep food names canonical and independent of portion wording. For example, save the food as **Avocado**, assign it to **Fruits**, and select **Custom unit**, enter **avocado**, and set the basis quantity to 1; diary quantities can then be entered as one avocado.
- Add saved-food sorting by name (A–Z) or category (A–Z), with food names alphabetized within each category. The selected view is applied immediately.
- Treat existing records without a category as **Other** without changing their food names, nutrients, or historical diary snapshots. Localize all new controls and refresh the offline cache.
- Add regression coverage for category persistence, legacy fallback and both sorting modes.


## v0.5.1 — development patch (not yet released)

- Leave the package-unit and portion-unit fields empty by default. Show “can” and “fish” as placeholders only; they are not saved unless the user enters them. Existing saved values remain visible when editing existing foods.
- Collapse the food-entry form by default behind an **Add new food** button, reducing the initial height of the Food Library tab.
- Add a separate **Saved foods** subsection beneath the editor so every added food remains visible and manageable independently of the collapsed form.
- Open the editor automatically when adding or editing a food; close and reset it after saving or cancelling. Localize the new controls in all four supported languages.
- Refresh the offline service-worker cache and add regression coverage for the collapsed form, blank placeholder fields and saved-food list.


## v0.5.0 — development milestone (not yet released)

- Add optional package metadata that distinguishes gross weight (container included), net weight (container excluded, packing liquid included) and drained weight (solid food after draining). Gross weight is informational only and is never used in nutrient calculations.
- Let users declare whether label nutrients refer to net or drained contents. Diary, recipe and inventory quantity selectors offer only conversions compatible with that nutritional basis.
- Support package and named-portion conversions. If an average portion weight is not entered, the app clearly treats drained weight divided by portion count as an estimate; an explicitly entered average portion weight takes precedence.
- Preserve entered amount/unit and canonical quantity in diary and inventory records, retain nutrient snapshots for historical entries, and keep existing foods and backups compatible without an IndexedDB schema migration.
- Add copy-version controls beside the version in the header and Settings, with localized clipboard feedback.
- Sort diary entries newest first; retain newest-first weight and inventory histories. Show the entered package/portion quantity in inventory transaction details.
- Add regression tests for gross/net/drained validation, can/fish conversions, recipe calculations, version copying controls and chronological ordering. Refresh the offline service-worker cache.


## v0.4.4 — development patch (not yet released)

- Change diary and recipe ingredient amount fields to accept digits and either decimal separator (comma or period), with up to three meaningful fractional digits.
- Preserve thousandths precision in diary and recipe ingredient displays instead of formatting amounts to tenths.
- Make the application version visible in the always-visible header as well as in Settings, and synchronize both displays with the application version constant.
- Refresh the offline service-worker cache and add regression coverage for decimal input and persistent version visibility.

## v0.4.3 — development patch (not yet released)

- Add **System** to the language selector. The app follows the device/browser language, maps supported regional Spanish/French and English UK variants, and falls back to English (US) when the system locale is unsupported.
- Preserve an explicit language choice until the user selects System; react to browser language-change events while System is selected.
- Display the application version in Settings and keep it synchronized with the package version.
- Update the offline service-worker cache and add regression coverage for language fallback and version visibility.

## v0.4.2 — development patch (not yet released)

- Change the diary entry defaults to an amount of **1** and meal **Lunch**.
- Allow declared food energy to be entered in either kcal or kJ while retaining kcal as the internal canonical unit for calculations and existing records.
- Add an independent kcal/kJ selector for the energy analytics graph and its summary; remember the selected graph unit locally.
- Hide chart pagination controls when there are no recorded points to plot.
- Correct the service-worker cache regression assertion and add tests for the new defaults and energy-unit handling.

## v0.4.1 — development patch (not yet released)

- Close the weight editor after a measurement is updated or an edit is cancelled; show a clearly labelled **Add measurement** action to reopen it.
- Keep all eight main navigation sections visible in a multi-row layout, eliminating horizontal tab scrolling.
- Add **Newer** and **Older** controls to the weight chart and each nutrition chart. Charts show up to 14 recorded points per page, display the visible range, and disable navigation at the ends.
- Localize the new controls in English (US), English (UK), Spanish and French.
- Add regression tests for editor closure, chart pagination and visible navigation.

## v0.4.0 — development milestone (not yet released)

- Kept the application strictly local: removed barcode lookup controls and all Open Food Facts requests. No cloud synchronization is implemented.
- Improved weight editing: selecting Edit now scrolls the measurement form into view, focuses the value field and clearly switches the form into update/cancel mode. The selected kg/lb unit remains consistent when editing or resetting the form.
- Improved weight and nutrition trend charts with visible date endpoints and accessible chart titles.
- Added plain-language recipe ingredient-unit guidance in English, Spanish and French.
- Retained separate protein, fat, carbohydrate and recorded-energy charts with period selection and known-data summaries.
- Retained locally stored recipes, per-serving calculations, one-tap diary logging and configurable local reminders.
- Updated the offline service-worker cache and regression tests to enforce the local-only scope.

Reminder delivery remains best-effort while the application is open. Browser or operating-system suspension may delay or prevent a reminder.

## v0.3.0 — development milestone (not yet released)

- Added locally stored recipes, ingredient quantities, per-serving macro/energy calculations and one-tap diary logging.
- Added IndexedDB schema v3 with a recipes store and backward-compatible restoration of v2 JSON backups.
- Added configurable daily food/weight notifications, notification permission handling and a 30-minute snooze while the PWA is open.
- Added recipe dependency safeguards, translations, offline precaching and regression tests.

## v0.2.0 — development milestone (not yet released)

- Moved language and appearance controls into a dedicated Settings section.
- Added separate daily trend charts for protein, fat, carbohydrates and recorded energy, with selectable periods.
- Added known-data averages and recorded-day counts without treating missing values as zero.
- Reworked Weight with an explicit edit/cancel state, measurement history limits, selectable chart ranges and summary statistics.
- Added responsive layouts, localized labels, offline precaching and automated analytics tests.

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

All versions above are development milestones until the corresponding automated and practical acceptance checks pass.

## v0.10.18 — preparation preset naming workflow

- Keep the default preparation profile name protected when applying a suggested preparation to it; show an explicit explanation instead of leaving the user to infer why the name did not change.
- Make “Add as new profile” available whenever food-specific suggestions exist. It creates a separately named custom profile from the selected suggestion, leaves the default profile intact, and starts with blank nutrition values so values from a different preparation are not copied as if verified.
- The new profile enters the existing confirmation workflow and becomes active for editing; the user must enter verified nutrition values and confirm “Add this profile”.
- Localize the new guidance and status messages in English (US), English (UK), Spanish and French. No database or backup-format migration.

## v0.10.17 — preparation and food-entry usability

- Replace boxed nutrient-unit suffixes with explicit, localized labels: Protein (g), Fat (g), Carbohydrates (g) and Fibre (g). Units now inherit the selected theme.
- Keep beverage guidance directly below the beverage checkbox, including when beverage fields are collapsed.
- Clarify preparation-profile management: explain the default/custom distinction, group portions and gross-to-edible settings under advanced profile settings, and provide a safe default-profile identity recovery action that does not alter nutrition values.
- Persist the protected default profile name consistently; retain editable default nutrition data and existing profile IDs, quantities, portions, yield settings and diary snapshots.
- Expand nut/seed presets with precise skin-on/skinless and hulled/unhulled terminology plus raw and dry-roasted states. Presets remain descriptive only and never infer nutrient values or edible yield.
- Localize all new labels and guidance in English (US), English (UK), Spanish and French. No database or backup-format migration.
