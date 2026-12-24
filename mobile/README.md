# ATELIER Mobile (Expo / React Native)

Native iOS & Android companion app for **ATELIER**, built with Expo SDK 58, Expo Router, React Native Reanimated, Gesture Handler, Haptics, and built-in `expo-camera`.

## Features

- **3-Step Animated Onboarding:** Welcome teaser → built-in **full-body camera** with live server-side photo validation (resolution, sharpness, vertical framing, lighting, head-to-toe silhouette) → built-in **garment camera scanner** with automatic background cleanup & pressing.
- **Parc Studio Fitting Room (`Fitting`):** Seamless `#EAECEB` porcelain stage with floating frosted-glass flank pills (`BlurView`) and the **3-row center-locked horizontal garment dial** (pan/swipe gestures + tap-to-center + haptic ticks + `LinearGradient` edge fades).
- **Floating Closet (`Closet`):** Borderless floating garment rails grouped by category (zero boxy retail cards), tap to wear or inspect.
- **Built-in Camera Scanner (`Scan`):** Full-body posture silhouette guide with 3-second hands-free countdown timer, flash toggle, camera flip, gallery import, and flat-lay garment framing reticle.
- **Discover & AI Setup (`Discover`):** Curated community closets with 1-tap try-on plus optional Hugging Face ZeroGPU (FLUX 3 Image Klein) / Gemini photorealistic try-on tokens (stored in session memory only).

## Running Locally

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with **Expo Go** on iOS/Android, or press `w` for the mobile web preview.

## Building & Uploading to TestFlight (EAS)

The app is configured with Bundle ID `io.idiaz.atelier`, an opaque 1024×1024 ATELIER app icon, `ITSAppUsesNonExemptEncryption: false`, and EAS profiles in `eas.json`.

### Interactive (local machine)

```bash
cd mobile
npm install
npx eas-cli build --platform ios --profile production --auto-submit
```

### Headless / CI (App Store Connect API Key)

Set `EXPO_TOKEN`, `ASC_API_KEY_P8`, `ASC_API_KEY_ID`, and `ASC_API_KEY_ISSUER_ID`, ensure an iOS App Record exists for `io.idiaz.atelier` in App Store Connect, then run:

```bash
node scripts/asc-prepare-signing.mjs
npx eas-cli build --platform ios --profile testflight --non-interactive
npx eas-cli submit --platform ios --profile testflight --latest --non-interactive
```

All generated certificates, `.mobileprovision`, `.p8`, and `credentials.json` files live under `credentials/` and are ignored by `.gitignore`.

