# Releasing a new version

Both apps look for a new version each time they open. They read the newest release of the public GitHub repository named in `package.json` (`repository`).

## Steps

1. Raise `version` in `package.json`, for example to `1.1.0`. Installed apps accept only a higher number. Put what is new on top of `web/lang/news.js`, with the same version and the day: the app shows it once after the update, and `npm test` fails without it.
2. Build: `desktop\build.bat`, and `node android/build.mjs` for the phone.
3. Sign: `node desktop/release.mjs sign`. This fills `dist/release` and stops if a private key is part of the repository, if the build is a test build, or if the version does not match.
4. Publish with the tag `v` + version, all files of `dist/release` and the "latest" mark:

```powershell
gh release create v1.1.0 (Get-ChildItem dist\release\*).FullName --repo KindaRusty/travel-animator --title "Travel Animator 1.1.0" --notes "What is new"
```

| File | Purpose |
|---|---|
| `TravelAnimator-Setup.exe` | installer, also used by updates |
| `update.txt`, `update.sig` | version, size and SHA-256 of the installer, and their signature |
| `TravelAnimator.apk` | Android app, also used by updates |
| `update-android.txt`, `update-android.sig` | the same for the APK |
| `SHA256SUMS.txt` | for people who want to compare what they downloaded |

The website has its own build: see [WEB.md](WEB.md).

## The two private keys

| Key | Signs | If it is lost | If somebody else gets it |
|---|---|---|---|
| `desktop/key/update-key.pem` | updates of both apps | installed apps can no longer update; everybody must install by hand once | they can make updates your users' apps accept, if they can also publish in your repository |
| `android/key/` | the APK | phones refuse the new version over the old one | they can make an APK that installs over yours |

Both folders are excluded from git. Keep a copy on a USB stick or in a password manager, never on GitHub.

## What protects the user

An update is accepted only when all of this is true (`desktop/update.cpp`):

1. It arrives over HTTPS from the releases of this repository; redirects must stay on GitHub.
2. `update.txt` carries a valid ECDSA P-256 signature of the owner's key. Taking over the GitHub account is not enough.
3. The installer has exactly the signed size and SHA-256. Anything else is deleted and never started.
4. The version is higher than the installed one, so an old release with a known fault cannot be offered again.
5. Windows' antivirus program has scanned the file, and the file stays locked from the last check until it starts.

The Android app follows rules 1 to 4 with `update-android.txt` (`android/src/vn/travelanimator/Updater.java`). It writes the download straight into an install session of Android, which other apps cannot reach, and drops the session when anything is wrong. Android then checks that the APK has the same `android/key` signature as the installed app, and asks the person before installing. The page inside the app cannot use the network at all.

The installer (`desktop/setup.cpp`):

- needs no administrator rights and changes nothing outside the user's account;
- loads Windows libraries from System32 only, so a DLL planted in the Downloads folder is ignored;
- checks every file against its SHA-256 in a separate folder, and replaces the old version only afterwards; if something fails, the old version comes back;
- installs into a folder of its own, and removes only that folder when uninstalling. Projects stay.

What this cannot do:

- The **first** download has no installed app to check it. Until the installer has a certificate from a certificate authority, Windows SmartScreen shows a warning, and people must take care to download from the right page. `SHA256SUMS.txt` helps to compare.
- A computer that already has a virus can change any program of the same user, this one included.
- If the private key is stolen, make a new one and ask everybody to install the next version by hand.

## Testing updates

`TEST_PORT=9444 TEST_VERSION=1.1.0` in the environment of `desktop\build.bat` gives a build that asks `http://127.0.0.1:9444` instead of GitHub. `release.mjs sign` refuses such builds. Build again without them afterwards.

The same two variables work for `node android/build.mjs --debug`; let the phone or emulator reach the computer with `adb reverse tcp:9444 tcp:9444`.
