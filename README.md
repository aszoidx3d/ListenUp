<div align="center">

# Listen Up

Android music player with synced lyrics, local playlists, downloads, and background playback.

[Download APK](./ListenUp.apk)

</div>

## Features
- Search and play music
- Synced lyrics (YouTube Music / LRCLIB)
- Local playlists and saved tracks
- Offline downloads and local imports
- Background playback with notification controls

## Install
1. Download [`ListenUp.apk`](./ListenUp.apk).
2. On Android, allow installing unknown apps for your browser/file manager.
3. Open the APK and install.

## Build (Android)
```bash
pnpm install
pnpm android:sync
cd android
./gradlew :app:assembleDebug
```

Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`

## Credits
Created by Abinas Panigrahy.
