# Grocery List

A phone-friendly grocery planner for keeping independent shopping lists, tracking trips, and reviewing spending. The app runs in a browser as a PWA and on Android through Capacitor.

## What you can do

- Create, rename, duplicate, archive, restore, and delete lists. Group lists by an optional store and manage stores in Lists.
- Add and rename items, adjust quantities and unit prices, and see line totals. Switch to Compact view for longer lists.
- Move items between **Still needed** and **In cart**, search within a list, and select multiple items for deletion. Swipe left for a confirmed delete or right to mark an item in cart. The remove button offers Undo.
- Set a budget for each list’s trip and see the remaining amount or how far over budget the cart is.
- Use **Finish trip** in the cart to save a receipt and reset the items for the next trip. Receipts retain their original totals, currency, and list and store names.
- Start from **Home** to see this month’s completed spending, resume shopping, create a list, or repeat a past trip.
- Search and filter Lists and History. Browse receipts by month or store, open their details, and delete them after confirmation.
- Choose PHP, VND, or USD in Settings. Changing the currency changes formatting and does not convert amounts.
- Use the system light or dark theme and text scaling. Android supports the system Back button and light haptic feedback.

## Screens

These images show the initial v3 design. The current Home screen uses monthly spending and each list has its own trip budget.

| Home | Lists | List detail |
| --- | --- | --- |
| ![Home](docs/images/grocery-v3-home.png) | ![Lists](docs/images/grocery-v3-lists.png) | ![List detail](docs/images/grocery-v3-list-detail.png) |
| History | Receipt detail | Settings |
| ![History](docs/images/grocery-v3-history.png) | ![Receipt detail](docs/images/grocery-v3-receipt-detail.png) | ![Settings](docs/images/grocery-v3-settings.png) |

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

The app has no account or backend. Lists, stores, receipts, preferences, and budgets are stored locally in the browser or Android WebView and do not sync across devices. Clearing app or browser data removes the local data.

The versioned state uses `grocery-app-state-v2`. The first launch after upgrading migrates the legacy list and receipts while retaining the original localStorage keys as a recovery copy. Legacy receipts keep their saved currency and budget information.

## Project structure

- `src/ui/` contains the React screens, navigation, dialogs, and state hooks.
- `src/domain/` contains list, item, budget, receipt, search, and summary logic.
- `src/storage/` handles local persistence, migration, and preferences.
- `src/styles/style.css` contains the design tokens and interaction styles.
- `android/` contains the Capacitor Android project.
- `tests/` contains the domain, storage, and UI tests.
- `docs/` contains design references and release instructions.
