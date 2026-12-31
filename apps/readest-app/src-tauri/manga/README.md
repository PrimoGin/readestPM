# readestPMG (manga part of readestPM)

readestPMG is Mihon (https://github.com/mihonapp/mihon, Apache-2.0) built into
readestPM as an Android library, so the whole thing installs as one APK
(package com.primogin.readest). The merged app is under readestPM's AGPL-3.0;
Mihon's LICENSE and notices are kept as they are in `mihon/`.

- `mihon.lock`: the Mihon commit used.
- `prepare.sh`: fetches that commit into `mihon/` (not committed), copies
  `overlay/` over it and runs `patch_mihon.py`. Run it before
  `pnpm tauri android build`.
- `overlay/app/build.gradle.kts`: Mihon's app turned into a library (`:manga`).
- `patch_mihon.py`: manifest changes (no second launcher icon, own
  FileProvider), name readestPMG instead of Mihon, root Gradle files set aside.
- `overlay/.../download/RenameOrCopy.kt` and `patch_downloader`: chapter
  downloads copy a file when renaming it fails (renames always fail for
  Android apps in 卓易通 on HarmonyOS), and an incomplete chapter shows an
  error notification. A copy cut off because the app was closed does not count
  as a downloaded chapter (`patch_half_copies`) and is made again.
- `gen/android/settings.gradle` includes Mihon's modules and its build-logic.

The Manga button in the library top bar calls the native-bridge command
`open_manga`, which starts `eu.kanade.tachiyomi.ui.main.MainActivity`.
