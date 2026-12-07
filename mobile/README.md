# One State Many Worlds — Android Wrapper App (Capacitor)

This directory contains the Capacitor Android wrapper app (`com.karnatakayatra.app`) pointing directly to the live web app at `https://karnataka-yatra-frontend.vercel.app` over HTTPS (`cleartext: false`).

---

## Prerequisites

1. **Node.js** 18+ and **npm**
2. **Android Studio** (Ladybug / Koala or newer) with:
   - Android SDK Platform (API 34 or newer)
   - Android SDK Build-Tools & Platform-Tools
   - JDK 17+ (bundled automatically with Android Studio)

---

## Step-by-Step: Open in Android Studio & Build the APK

### 1. Sync Capacitor (only needed if you edit `capacitor.config.json` or `www/`)
From the `mobile/` directory:
```bash
cd mobile
npm install
npx cap sync android
```

### 2. Open the Android Project in Android Studio
Run from `mobile/`:
```bash
npx cap open android
```
*(Or open **Android Studio → Open** and select the `mobile/android` folder directly.)*

Wait for Android Studio to finish indexing and running the initial **Gradle Sync** (shown in the bottom status bar).

### 3. Run on an Emulator or Physical Android Phone (Optional Test)
1. Connect an Android phone with **USB Debugging** enabled (or start an Android Virtual Device in **Device Manager**).
2. Click the green **Run 'app' (▶)** button at the top of Android Studio.
3. Verify the app launches and loads `https://karnataka-yatra-frontend.vercel.app`.

### 4. Build an Installable Debug APK (Quick Sharing / Sideloading)
1. In the Android Studio menu bar, click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
2. Once the build finishes, click **locate** in the bottom-right notification toast, or find the APK at:
   ```text
   mobile/android/app/build/outputs/apk/debug/app-debug.apk
   ```
3. Transfer `app-debug.apk` to any Android device and tap it to install.

### 5. Build a Signed Release APK / AAB (For Distribution or Play Store)
1. In Android Studio, click **Build → Generate Signed App Bundle or APK…**.
2. Choose **APK** (for direct `.apk` installation) or **Android App Bundle** (for Google Play), then click **Next**.
3. Click **Create new…** to generate a `.jks` keystore file (store this keystore file and its passwords outside the Git repository — never commit `.jks` or `.keystore` files).
4. Select the **release** build variant and click **Create**.
5. Your signed release APK will be generated at:
   ```text
   mobile/android/app/release/app-release.apk
   ```

---

## CORS Note for Backend Cookie Sessions
Capacitor's WebView loads directly from `https://karnataka-yatra-frontend.vercel.app` (`server.url`), so API requests originate from `https://karnataka-yatra-frontend.vercel.app` — matching `CLIENT_URL` on Render without needing extra CORS changes.
