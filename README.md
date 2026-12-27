# Grocery List

A phone-friendly grocery planner for keeping independent shopping lists, tracking trips, and reviewing spending. The app runs in a browser as a PWA and on Android through Capacitor.

## What you can do

- Create, edit (name + store), pin, duplicate, archive, restore, and delete lists. Group lists by an optional store and manage stores in Lists.
- Add and edit items with optional units, notes, and aisle categories (Produce, Dairy, Meat, Pantry, Frozen, Household, Other). Supports quick-add shorthand (e.g., `2 kg Chicken`), smart suggestions with price/unit memory, and duplicate-item prompts.
- Toggle **Group by aisle**, sort by Manual / A–Z / Recently added / Price, or switch to Compact view for longer lists.
- Move items between **Still needed** and **In cart**, search within a list, and select multiple items for deletion. Swipe left for a confirmed delete or right to mark an item in cart. The remove button offers Undo.
- Set a trip budget per list with **Planned vs. Budget** and **Cart vs. Budget** indicators, plus an optional **monthly spending target** shown on Home.
- Use **Finish trip** (with confirmation) in the cart to save a receipt and reset the items for the next trip. Repeat full or partial trips from Home or directly from a receipt.
- Review spending insights in History with a compact, interactive 6-month trend chart, optional target line, and collapsible **More details** (average trip cost, by-store breakdown, and item price changes).
- Edit receipt metadata or add forgotten line items, and **Share / Copy** lists and receipts as plain text.
- Search and filter Lists and History, browse receipts by month (with older months collapsed for large histories) or by store, and delete them after confirmation.
- Export/import full JSON backups (with schema validation and **Merge / Replace** preview) and export receipts as CSV from **Settings → Data**.
- Choose PHP, VND, or USD and pick from 4 light/dark-aware color themes (Forest, Ocean, Berry, Graphite) in Settings. Android supports the system Back button, light haptic feedback, and app icon shortcuts (*New list*, *Resume shopping*).

## Screens

These images show the v4.0.0 design across Home, Lists, List detail (grouped by aisle), History (with the compact spending trend chart), Receipt detail (with last-paid price comparisons), and Settings (with Data backup/export).

| Home | Lists | List detail |
| --- | --- | --- |
| ![Home](docs/images/grocery-v4-home.png) | ![Lists](docs/images/grocery-v4-lists.png) | ![List detail](docs/images/grocery-v4-list-detail.png) |
| History | Receipt detail | Settings |
| ![History](docs/images/grocery-v4-history.png) | ![Receipt detail](docs/images/grocery-v4-receipt-detail.png) | ![Settings](docs/images/grocery-v4-settings.png) |

The [Home, Lists, and History implementation approach](docs/home-lists-history-implementation-approach.md) records the original design and migration plan. The app includes subsequent changes to budgets, search, and item editing.

## Run locally

Use Node.js 22 and npm. Android builds also require Android Studio or the Android SDK and Java 21.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The production web build goes to `dist/`.

```sh
npm test
npm run build
npm run preview
```

For PWA installation, serve the build over HTTPS or use localhost and choose the browser’s install option.

## Android builds

Build and sync the web app before opening Android Studio or creating a debug APK.

```sh
npm run build
npx cap sync android
npx cap open android
```

For a debug APK, run `./gradlew assembleDebug` from `android/`. The APK is written under `android/app/build/outputs/apk/debug/`.

For a release APK, use the combined build and sync command with Java 21.

```sh
npm run build:android:release
```

The release APK is written to `android/app/build/outputs/apk/release/grocery-list-v3.0.0-release.apk` for version 3.0.0. APKs are generated locally and excluded from Git. After merging, build the merged revision and follow the [release notes](docs/release-notes.md) to share the updated APK through Drive.

## Data and privacy

The app has no account or backend. Lists, stores, receipts, preferences, and budgets are stored locally using **IndexedDB** (with a `localStorage` fallback and automatic migration) and do not sync across devices. Clearing app or browser data removes the local data; use **Settings → Data** to export a JSON backup or receipt CSV at any time.

The versioned state uses `grocery-app-state-v2`. The first launch after upgrading migrates the legacy list and receipts while retaining the original localStorage keys as a recovery copy. Legacy receipts keep their saved currency and budget information.

## Project structure

- `src/ui/` contains the React screens, navigation, dialogs, and state hooks.
- `src/domain/` contains list, item, budget, receipt, search, and summary logic.
- `src/storage/` handles local persistence, migration, and preferences.
- `src/styles/style.css` contains the design tokens and interaction styles.
- `android/` contains the Capacitor Android project.
- `tests/` contains the domain, storage, and UI tests.
- `docs/` contains design references and release instructions.

## License

This project is licensed under the [MIT License](LICENSE).
