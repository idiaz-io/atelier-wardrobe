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
