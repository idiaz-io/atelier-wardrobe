# ATELIER — Private Digital Wardrobe, Virtual Fitting Studio & Mobile App

ATELIER is an editorial AI wardrobe platform that turns everyday clothing photos into pressed studio cutouts, validates your full-body model photo, lets you swipe complete outfits directly on yourself with a tactile 3-row garment dial, pairs online store finds via a Chrome shopping extension, and enables shoppable community closets with referral tracking.

**Live Web App:** https://atelier-1002754238801.asia-southeast1.run.app

---

## Key Features

- **Guided 3-Step Onboarding (`OnboardingFlow`):**
  1. **Editorial Welcome:** Minimal gallery introduction with an animated wardrobe preview.
  2. **Full-Body Model Validation (`/api/ai/validate-model`):** Upload a full-body photo (or test with Studio Model I/II) with a live scanning sweep and 4 server-side computer-vision checks powered by Sharp: resolution & Laplacian sharpness, vertical framing ratio, lighting balance, and head-to-toe silhouette detection.
  3. **Closet Photo Scanner:** Upload casual clothing photos (or press the interactive **Try Demo: Wrinkled Jacket** sweep) to build your first pressed studio cutouts before entering the fitting room.
- **Parc Studio Fitting Room (`FittingStudioView` & `GarmentCarouselDial`):**
  - Seamless cool gallery porcelain backdrop (`#EAECEB`) with edge-feathered studio portrait blending.
  - Utilitarian uppercase wardrobe counter (`YOUR WARDROBE (N)`), occasion filters, and floating frosted-glass flank pills displaying active outerwear/tops and bottoms with clickable fit adjustment popovers.
  - **3-Row Center-Locked Horizontal Garment Dial:** Smoothly swipe, scroll, click, or use arrow keys across Outerwear & Tops, Bottoms, and Footwear (plus `+ Hats & Bags`), locking active pieces under the center hairline axis marker with focus scaling and edge fade masks.
  - **Dual-Engine Photorealistic AI Try-On (`lib/aiEngine.js`):** Supports **Hugging Face ZeroGPU** (FLUX 3 Image Klein default, FLUX.2 Klein 9B, FASHN VTON v1.5, Leffa VTON) and **Google AI Studio Gemini** (Nano Banana models). User tokens/keys remain session-only in request headers (`X-HF-Token`, `X-Gemini-Api-Key`) and are never persisted on the server.
- **Floating Borderless Closet (`WardrobeView`):** Pure garment rails grouped by category (`Outerwear`, `Tops & Knits`, `Trousers & Skirts`, `Footwear`, `Hats & Bags`) with zero e-commerce card boxes or price clutter, quick hover `Wear` pills, and slide-over detail drawers with before/after comparison.
- **Expo Mobile App (`mobile/`):** Built with **Expo SDK 58**, React Native, Expo Router, Reanimated, Gesture Handler, Haptics, `expo-blur`, `expo-linear-gradient`, and `expo-camera`. Includes:
  - Live **built-in camera scanner** with SVG posture silhouette guide, 3-second countdown timer, flash, flip, flat-lay garment reticle, and gallery picker.
  - Matching `#EAECEB` stage with frosted flank pills and tactile 3-row center-locked garment dial.
  - Custom floating glass bottom tab dock (`Fitting`, `Closet`, `Scan`, `Discover`).
- **Shop Closets & Referrals (`MarketplaceView`):** Curated public closets, full lookbooks, try-on from any creator's closet, and a Creator Hub with referral link tracking and analytics.
- **Chrome Shopping Extension (`extension/`):** Manifest V3 side-panel browser extension (plus an interactive simulator on the `Extension` tab) that detects clothing on retail pages so shoppers can try finds paired with pieces they already own.

---

## Tech Stack

- **Web Frontend:** React 19, TypeScript, Vite 6, Framer Motion 12, Lucide Icons, custom porcelain editorial CSS design system (`Cormorant Garamond`, `Plus Jakarta Sans`, `JetBrains Mono`).
- **Mobile App:** Expo SDK 58, React Native, Expo Router, Reanimated, Gesture Handler, `expo-camera`, `expo-haptics`, `expo-blur`, `expo-linear-gradient`.
- **Backend:** Node.js 22, Express (`server.js`), Sharp CV image processing & model validation (`lib/garmentProcessor.js`), AI try-on & styling engine (`lib/aiEngine.js`).
- **Data & Auth:** Firebase Web SDK (Google Sign-In) + Cloud Firestore Enterprise (`atelier-db`) with audited security rules (`firestore.rules`).
- **Hosting:** Google Cloud Run (`asia-southeast1`).

---

## Project Structure

```text
├── index.html                  # App entry, Google Fonts & ATELIER monogram favicon
├── server.js                   # Express API (/api/ai/validate-model, try-on, press, extension ZIP)
├── firestore.rules             # Audited Firestore security rules
├── firebase-blueprint.json     # Data model & collections schema
├── firebase-applet-config.json # Public Firebase Web SDK client configuration
├── lib/
│   ├── aiEngine.js             # FLUX 3 / FASHN / Leffa (HF) + Gemini virtual try-on & stylist
│   ├── garmentProcessor.js     # Sharp CV model validation, cutout cleanup & garment pressing
│   ├── storage.js              # Firestore/server data helpers
│   ├── seedData.js             # Curated starter archive, models & creator closets
│   └── extensionZip.js         # Packages extension/ for direct browser download
├── src/
│   ├── App.tsx                 # Top-level navigation, onboarding, auth & AI setup modal
│   ├── components/             # OnboardingFlow, FittingStudioView, GarmentCarouselDial, WardrobeView, MarketplaceView, ExtensionView, Header, modals
│   ├── data/store.ts           # Firestore subscriptions & API client
│   ├── utils/tryOnRenderer.ts  # Edge-feathered 2D canvas fitting renderer & look-card exporter
│   └── styles/                 # Porcelain editorial design tokens & stylesheet
├── mobile/                     # Expo SDK 58 mobile app (iOS, Android & Web)
│   ├── app/                    # Expo Router screens (onboarding + Fitting/Closet/Scan/Discover tabs)
│   └── src/                    # ModelStage, GarmentDial, CameraScanner, AtelierContext, API service
├── public/assets/              # Editorial model portraits, cutouts, avatars & demo photos
├── extension/                  # Unpacked Chrome extension (Manifest V3)
└── scripts/                    # Asset preparation scripts
```

---

## Local Development

### Web & API

**Prerequisites:** Node.js 22+ and npm.

```bash
npm install
npm run dev        # Run frontend + backend in development mode
npx tsc --noEmit   # Typecheck
npm run build      # Production build into dist/
npm start          # Serve dist/ + API via server.js
```

### Expo Mobile App (`mobile/`)

```bash
cd mobile
npm install
npx expo start
```

Open with **Expo Go** on iOS/Android to test the live built-in camera scanner, haptic 3-row garment dial, and floating glass dock, or press `w` to preview on web. By default, `mobile/src/services/api.ts` points at the live Cloud Run backend.

### Chrome Extension (`extension/`)

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension/` folder (or download the pre-packaged ZIP directly from the **Extension** tab inside the app).

---

## Deployment (Google Cloud Run)

```bash
npm run build
gcloud alpha run deploy atelier \
  --source . \
  --no-build \
  --base-image=nodejs22 \
  --run-upload \
  --region=asia-southeast1 \
  --allow-unauthenticated
```
