# Web Tok Native Android App (`/apk`)

This folder contains the **native Material You (M3) Android app** for Web Tok (`https://webtok-nqo1.onrender.com`) and the prebuilt signed `webtok.apk` (`v2.0.0`) — built from scratch with Android SDK views and `VideoView` (no WebView).

## Features
- **Auth (`AuthView.java`)**: Native sign-in and account creation against `/api/auth/login` and `/api/auth/signup` with automatic JWT refresh.
- **Vertical Video Feed (`FeedView.java`)**: Full-screen swipe-up/down `VideoView` feed, tap to pause/play, likes, follow toggle, share sheet, and Material You comments modal.
- **Messages (`MessagesView.java`)**: Mutual-friends DM list and live chat threads.
- **Profile (`ProfileView.java`)**: Material You profile card, follower/following/video stats, video grid with fullscreen playback, and sign-out.
- **More (`MoreView.java`)**: Shortcuts to Upload, Games, Tok Shop, Activity, Sounds/Webify, Developer Studio, and staff-only Admin panel.
- **Material You Theme (`Ui.java`)**: Adapts automatically to Android Light/Dark mode using M3 tonal surfaces.

## Install on Android
1. Download `webtok.apk` (or tap **Get Android APK** on `https://webtok-nqo1.onrender.com`).
2. Open `WebTok.apk` on your Android phone (`minSdk 24` / Android 7.0+).
3. Allow **Install unknown apps** if prompted.

## Rebuild
Run inside a shell with JDK 17, `zip`, and Android SDK 34 (`ANDROID_HOME`):
```bash
./build.sh
```
