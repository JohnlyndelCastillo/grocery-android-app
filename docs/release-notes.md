# Building and sharing an Android update

This project distributes Android APKs privately through Google Drive. APKs are generated locally and are excluded from Git.

## Prepare a release

1. Before merging, set the version in `package.json` and `android/app/build.gradle` to the intended release version. Increment Android’s `versionCode` for each update.
2. Merge the reviewed changes into `main`.
3. In the local release checkout, pull the merged revision and install dependencies if needed.

   ```sh
   git switch main
   git pull --ff-only
   npm ci
   ```

4. With Java 21 and the Android SDK available, build and sync the release.

   ```sh
   npm run build:android:release
   ```

   The command builds the web app, syncs Capacitor, and runs the Android release build. To use cached Gradle dependencies, append `-- --offline` when invoking the command.

5. Find the APK at `android/app/build/outputs/apk/release/grocery-list-v<versionName>-release.apk`.
6. Upload the generated APK to the project’s Drive location and replace the previous download. Drive is updated manually.

A release APK built from the PR can be used after merging if the merged source is unchanged. Rebuild from `main` if any changes land after the build.

## Installing an update

Users download the new APK from Drive and install it over the existing app. They may need to allow installation from Drive or their browser in Android settings. They should not uninstall the old app first; uninstalling erases the locally stored grocery list.

## Keep the signing key consistent

For this private distribution workflow, the release APK uses the same local Android debug signing key as the debug APKs already shared with friends. This allows those existing installations to accept release updates without uninstalling. Keep `~/.android/debug.keystore` backed up and use the same computer/key for all future builds. If the key is lost or replaced, Android will reject updates signed with the new key, and users would have to uninstall and lose their local data before installing the differently signed app.

This signing setup is for private APK sharing. Do not use the debug key for publishing the app on Google Play.
