# Listen Up — Release 1.2.0 builds

All operating-system builds of **Listen Up 1.2.0** are stored in this folder. Binaries are tracked with Git LFS; use the GitHub web UI download button or `git lfs pull` after cloning.

| Platform | File | How to install |
| --- | --- | --- |
| Android | `ListenUp.apk` | Open the APK on your phone and allow installation from unknown apps (or `adb install -r ListenUp.apk`). |
| iPhone / iPad (iOS 15+) | `Listen-Up-1.2.0-unsigned.ipa` | Ad-hoc signed IPA for sideloading with Sideloadly, AltStore, or ESign. |
| Windows 10 / 11 | `Listen-Up-Setup-1.2.0.exe` | Run the NSIS installer. |
| Linux (any distro) | `Listen-Up-1.2.0.AppImage` | `chmod +x Listen-Up-1.2.0.AppImage` then run it. |
| Linux (Debian / Ubuntu) | `listenup_1.2.0_amd64.deb` | `sudo apt install ./listenup_1.2.0_amd64.deb` |
| macOS (Apple Silicon) | `Listen-Up-1.2.0-arm64.dmg` | Open the DMG and drag Listen Up to Applications. |
| macOS (Intel) | `Listen-Up-1.2.0-x64.dmg` | Open the DMG and drag Listen Up to Applications. |

Every build is also published on the [GitHub Releases](https://github.com/aszoidx3d/ListenUp/releases) page with `SHA256SUMS.txt`.

Created by Abinas Panigrahy. No account required.
