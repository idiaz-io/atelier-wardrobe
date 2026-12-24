# ATELIER — Private Digital Wardrobe & Virtual Fitting Studio

ATELIER is an editorial AI wardrobe platform that turns everyday clothing photos into pressed studio cutouts, lets users try complete outfits on their own saved full-body photo, pairs online store finds via a Chrome shopping extension, and enables shoppable community closets with referral tracking.

**Live App:** https://atelier-1002754238801.asia-southeast1.run.app

---

## Key Features

- **Editorial Landing (`Home`):** Interactive live outfit preview, real Before/After garment cleanup showcase, instant jacket swap preview, and a 3-step walkthrough.
- **Virtual Fitting Room (`Fitting Room`):**
  - **Instant 2D Layering Preview:** Real-time garment layering with auto-trimmed cutout bounds, draggable anatomical fit guides (`Align Fit`), per-piece fit sliders, and instant occasion outfit suggestions (`Work`, `Weekend`, `Evening`, `Travel`).
  - **Photorealistic AI Try-On:** Dual-engine backend (`lib/aiEngine.js`) supporting **Hugging Face ZeroGPU** (Black Forest Labs FLUX 3 Image Klein, FLUX.2 Klein 9B, FASHN VTON v1.5, Leffa VTON) and **Google AI Studio Gemini** (Nano Banana models). User tokens/keys are passed per session via request headers and never persisted on the server.
- **Photo Cleaner & Presser (`+ Add Clothes`):** Strips backgrounds, removes clutter, balances daylight, and smooths creases from casual phone photos into transparent studio cutouts, with optional manual erase refinement and automatic metadata tagging.
- **My Closet (`My Closet`):** Museum-pedestal wardrobe grid with category pills, visual color swatch filtering, wishlist tracking, and before/after detail drawers.
- **Shop Closets & Referrals (`Shop Closets`):** Curated public closets, full lookbooks, try-on from any creator's closet, and a Creator Hub with referral link tracking and analytics.
- **Chrome Shopping Extension (`extension/`):** Side-panel browser extension (plus an interactive in-app simulator on the `Extension` tab) that detects clothing on retail pages so shoppers can try on jackets or tops paired with bottoms they already own.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Lucide Icons, custom warm-white editorial CSS design system (`src/styles/tokens.css`, `src/styles/app.css`).
- **Backend:** Node.js 22, Express (`server.js`), Sharp image processing (`lib/garmentProcessor.js`), AI try-on & styling engine (`lib/aiEngine.js`).
- **Data & Auth:** Firebase Web SDK (Google Sign-In) + Cloud Firestore Enterprise (`atelier-db`) with audited security rules (`firestore.rules`).
- **Hosting:** Google Cloud Run (`asia-southeast1`).

---

## Project Structure

```text
├── index.html                  # App entry & ATELIER monogram favicon
├── server.js                   # Express API, static asset server & extension ZIP endpoint
├── firestore.rules             # Audited Firestore security rules
├── firebase-blueprint.json     # Data model & collections schema
├── firebase-applet-config.json # Public Firebase Web SDK client configuration
├── lib/
│   ├── aiEngine.js             # FLUX 3 / FASHN / Leffa (HF) + Gemini virtual try-on & stylist
│   ├── garmentProcessor.js     # Background cleanup, pressing & cutout processing
│   ├── storage.js              # Firestore/server data helpers
│   ├── seedData.js             # Curated starter archive, models & creator closets
│   └── extensionZip.js         # Packages extension/ for direct browser download
├── src/
│   ├── App.tsx                 # Top-level navigation, auth & preferences modal
│   ├── components/             # HomeView, FittingStudioView, WardrobeView, MarketplaceView, ExtensionView, modals
│   ├── data/store.ts           # Firestore subscriptions & API client
│   ├── utils/tryOnRenderer.ts  # 2D canvas fitting renderer & look-card exporter
│   └── styles/                 # Design tokens & editorial stylesheet
├── public/assets/              # Editorial model portraits, cutouts, avatars & demo photos
├── extension/                  # Unpacked Chrome extension (Manifest V3)
└── scripts/                    # Asset preparation scripts
```

---

## Local Development

**Prerequisites:** Node.js 22+ and npm.

```bash
# Install dependencies
npm install

# Run frontend + backend in development mode
npm run dev

# Typecheck & build for production
npx tsc --noEmit
npm run build

# Start production server (serves dist/ + API)
npm start
```

### Loading the Chrome Extension Locally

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
