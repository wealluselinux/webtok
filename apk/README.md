# Web Tok Android APK

This folder contains the Android WebView wrapper app for Web Tok (`https://webtok-nqo1.onrender.com`) and the prebuilt signed `webtok.apk`.

## Contents
- `webtok.apk` — Signed Android APK ready to install on Android 7.0+ (`minSdk 24`, `targetSdk 34`).
- `AndroidManifest.xml` — App manifest (`com.webtok.app`) with internet, file upload, and audio/camera permissions for calls.
- `src/com/webtok/app/MainActivity.java` — Full-screen Material You WebView container with file picker, voice-call permissions, fullscreen video, back navigation, and offline retry view.
- `res/` — Material You dark theme and launcher icons generated from `public/images/logo.png`.
- `build.sh` — Reproducible CLI build script (`aapt2`, `javac`, `d8`, `zipalign`, `apksigner`).

## Install on Android
1. Download `webtok.apk` (or tap **Get Android APK** on the Web Tok home page).
2. Open the downloaded `WebTok.apk` file on your Android phone.
3. If prompted, allow **Install unknown apps** for your browser or file manager.

## Rebuild
Run inside a shell with JDK 17, `zip`, and Android SDK 34 (`ANDROID_HOME`):
```bash
./build.sh
```
