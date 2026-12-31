import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { processGarmentImage, processGarmentBuffer, processModelImage, validateModelImage } from './lib/garmentProcessor.js';
import {
  composeOutfits,
  geminiAnalyzeGarment,
  geminiCreateStudioModel,
  geminiCutoutGarment,
  geminiDetectGarments,
  geminiDetectModelLandmarks,
  geminiValidateModelPhoto,
  runVirtualTryOn,
} from './lib/aiEngine.js';
import {
  initStorage,
  getStorageInfo,
  getPublicFirebaseConfig,
  seedShowcaseIfEmpty,
  verifyFirebaseBearer,
  verifyAuthUser,
  revokeSessionToken,
  signUpWithEmailPassword,
  signInWithEmailPassword,
  createMobileAuthCodeFromFirebaseToken,
  redeemMobileAuthCode,
  getUserCloset,
  saveUserModelDoc,
  saveUserGarmentDoc,
  updateUserGarmentDoc,
  deleteUserGarmentDoc,
  saveUserLookDoc,
  deleteUserLookDoc,
  saveUserPreferencesDoc,
  recordReferralEvent,
  getGarmentById,
  createExtensionToken,
  resolveExtensionToken,
  getExtensionSyncData,
  saveWishlistGarment,
  getPublicCreatorsAndCounts,
} from './lib/storage.js';
import { streamExtensionZip } from './lib/extensionZip.js';
import { SIMULATOR_STORE_ITEMS, STUDIO_MODELS } from './lib/seedData.js';

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

initStorage();
seedShowcaseIfEmpty().catch((err) => console.warn('[boot] seed notice:', err.message));

const app = express();
app.disable('x-powered-by');

app.use(
  cors({
    origin: (origin, cb) => {
      if (
        !origin ||
        origin.startsWith('chrome-extension://') ||
        origin.startsWith('http://localhost') ||
        origin.startsWith('http://127.0.0.1') ||
        origin.startsWith('exp://') ||
        origin.endsWith('.run.app') ||
        origin.endsWith('.cloud.run')
      ) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Gemini-Api-Key', 'X-HF-Token', 'X-Extension-Token'],
  })
);
app.use(express.json({ limit: '16mb' }));

// SSRF protection for external product URL extraction
function isPrivateIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  const low = ip.toLowerCase();
  if (low === '::1' || low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80:') || low === '::') return true;
  if (low.startsWith('::ffff:')) return true;
  return false;
}

async function assertSafeExternalUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http and https URLs are supported.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Private or local addresses are not allowed.');
  }
  if (net.isIP(hostname) && isPrivateIp(hostname)) {
    throw new Error('Private IP addresses are not allowed.');
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Target host resolves to a restricted IP address.');
  }
  return parsed.toString();
}

function getBaseUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function parsePriceNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
  const m = String(val || '').replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  return m ? Math.round(Number(m[1])) : 0;
}

// 1. Health & configuration
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    ...getStorageInfo(),
    serverGeminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: Date.now(),
  });
});

app.get('/api/ai/status', (req, res) => {
  res.json({
    ok: true,
    serverGeminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    serverHfConfigured: Boolean(process.env.HF_TOKEN),
  });
});

app.get('/api/catalog/public', async (req, res) => {
  try {
    const data = await getPublicCreatorsAndCounts();
    res.json({ ok: true, ...data, studioModels: STUDIO_MODELS, simulatorItems: SIMULATOR_STORE_ITEMS });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 1b. Multi-User Authentication (Email/Password + Mobile Google Sign-In Bridge)
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { email, password, displayName } = req.body || {};
    const session = await signUpWithEmailPassword({ email, password, displayName });
    res.json({ ok: true, ...session });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || 'Sign-up failed.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const session = await signInWithEmailPassword({ email, password });
    res.json({ ok: true, ...session });
  } catch (err) {
    res.status(401).json({ ok: false, error: err.message || 'Sign-in failed.' });
  }
});

app.post('/api/auth/exchange-firebase', async (req, res) => {
  try {
    const { idToken } = req.body || {};
    if (!idToken) return res.status(400).json({ ok: false, error: 'idToken is required.' });
    const out = await createMobileAuthCodeFromFirebaseToken(idToken);
    res.json({ ok: true, ...out });
  } catch (err) {
    res.status(401).json({ ok: false, error: err.message || 'Could not verify Google account.' });
  }
});

app.post('/api/auth/redeem-code', async (req, res) => {
  try {
    const { code } = req.body || {};
    if (!code) return res.status(400).json({ ok: false, error: 'code is required.' });
    const session = await redeemMobileAuthCode(code);
    res.json({ ok: true, ...session });
  } catch (err) {
    res.status(401).json({ ok: false, error: err.message || 'Invalid sign-in code.' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const user = await verifyAuthUser(req);
    if (!user) return res.status(401).json({ ok: false, error: 'Not authenticated.' });
    res.json({ ok: true, user });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    await revokeSessionToken(req);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Native iOS/Android Google Sign-In bridge page opened via ASWebAuthenticationSession
app.get('/mobile-auth', (req, res) => {
  const fbCfg = getPublicFirebaseConfig();
  const safeCfgJson = JSON.stringify(fbCfg || {}).replace(/</g, '\\u003c');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Atelier-Mobile-Auth', '1');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ATELIER — Sign in with Google</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#EAECEB;color:#121211;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;box-sizing:border-box}
    .card{width:100%;max-width:360px;background:rgba(255,255,255,.88);border:1px solid rgba(18,18,17,.08);border-radius:24px;padding:28px;text-align:center}
    .word{font-size:13px;letter-spacing:4px;font-weight:600;margin-bottom:14px}
    h1{font-size:22px;font-weight:500;margin:0 0 8px}
    p{font-size:13.5px;line-height:1.5;color:#565652;margin:0 0 20px}
    button{width:100%;height:48px;border:0;border-radius:999px;background:#121211;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
    button:disabled{opacity:.5}
    .err{color:#B34235;font-size:12.5px;margin-top:12px}
  </style>
</head>
<body>
  <div class="card">
    <div class="word">ATELIER</div>
    <h1>Sign in with Google</h1>
    <p id="status">Continue to sync your private closet, studio model, and saved looks.</p>
    <button id="goBtn">Continue with Google</button>
    <div id="err" class="err"></div>
  </div>
  <script type="module">
    import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
    import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
    const cfg = ${safeCfgJson};
    const statusEl = document.getElementById('status');
    const errEl = document.getElementById('err');
    const btn = document.getElementById('goBtn');
    const app = initializeApp(cfg);
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    async function completeWithUser(user) {
      statusEl.textContent = 'Returning to ATELIER…';
      btn.disabled = true;
      const idToken = await user.getIdToken(true);
      const r = await fetch('/api/auth/exchange-firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await r.json();
      if (!r.ok || !data.code) throw new Error(data.error || 'Could not complete sign-in.');
      window.location.replace('atelier://auth?code=' + encodeURIComponent(data.code));
    }

    getRedirectResult(auth).then((res) => {
      if (res && res.user) return completeWithUser(res.user);
    }).catch((e) => {
      errEl.textContent = e?.message || 'Google sign-in failed.';
      btn.disabled = false;
    });

    btn.addEventListener('click', async () => {
      errEl.textContent = '';
      btn.disabled = true;
      statusEl.textContent = 'Opening Google Sign-In…';
      try {
        const res = await signInWithPopup(auth, provider);
        await completeWithUser(res.user);
      } catch (e) {
        if (e && /popup-blocked|popup-closed|operation-not-supported/i.test(String(e.code || e.message))) {
          await signInWithRedirect(auth, provider);
          return;
        }
        errEl.textContent = e?.message || 'Could not sign in with Google.';
        statusEl.textContent = 'Tap below to try again.';
        btn.disabled = false;
      }
    });
  </script>
</body>
</html>`);
});

// 1c. Personal Cloud Closet CRUD (Authenticated Per-User)
async function requireAuthUser(req, res) {
  const user = await verifyAuthUser(req);
  if (!user) {
    res.status(401).json({ ok: false, error: 'Sign in required.' });
    return null;
  }
  return user;
}

app.get('/api/me/closet', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    const data = await getUserCloset(user.uid);
    res.json({ ok: true, user, ...data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.put('/api/me/model', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    const model = await saveUserModelDoc(user.uid, req.body || {});
    res.json({ ok: true, model });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/me/garments', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    const garment = await saveUserGarmentDoc(user.uid, req.body || {});
    res.json({ ok: true, garment });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/me/garments/:id', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    const garment = await updateUserGarmentDoc(user.uid, String(req.params.id || ''), req.body || {});
    res.json({ ok: true, garment });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/me/garments/:id', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    await deleteUserGarmentDoc(user.uid, String(req.params.id || ''));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/me/looks', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    const look = await saveUserLookDoc(user.uid, req.body || {});
    res.json({ ok: true, look });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/me/looks/:id', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    await deleteUserLookDoc(user.uid, String(req.params.id || ''));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/me/preferences', async (req, res) => {
  try {
    const user = await requireAuthUser(req, res);
    if (!user) return;
    const prefs = await saveUserPreferencesDoc(user.uid, req.body?.fitOverrides || {});
    res.json({ ok: true, ...prefs });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// 2. AI Multi-Garment Detection & Nano Banana Cutout / Pressing Studio
app.post('/api/ai/detect-garments', async (req, res) => {
  try {
    const { imageBase64 } = req.body || {};
    if (!imageBase64) return res.status(400).json({ ok: false, error: 'imageBase64 is required' });
    const geminiKey = String(req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '').trim();
    if (!geminiKey) {
      return res.json({ ok: false, code: 'TOKEN_REQUIRED', items: [] });
    }
    const result = await geminiDetectGarments(imageBase64, geminiKey);
    res.json(result);
  } catch (err) {
    console.error('[detect-garments]', err);
    res.status(500).json({ ok: false, error: err.message || 'Detection failed', items: [] });
  }
});

app.post('/api/ai/press-garment', async (req, res) => {
  try {
    const { imageBase64, alreadyCutout, pressStrength, brightnessBoost, categoryHint, tolerance, skipAiCutout, targetItem } = req.body || {};
    if (!imageBase64) return res.status(400).json({ error: 'imageBase64 is required' });

    const geminiKey = String(req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '').trim();
    let workingImage = imageBase64;
    let aiCutoutModel = null;
    let aiMeta = targetItem?.title ? targetItem : null;

    if (geminiKey && !alreadyCutout && !skipAiCutout) {
      const [cutoutRes, metaRes] = await Promise.all([
        geminiCutoutGarment(imageBase64, geminiKey, targetItem?.category || categoryHint || '', targetItem || null).catch(() => null),
        aiMeta ? Promise.resolve(aiMeta) : geminiAnalyzeGarment(imageBase64, geminiKey).catch(() => null),
      ]);
      aiMeta = metaRes || aiMeta;
      if (cutoutRes?.ok && cutoutRes.imageBase64) {
        workingImage = cutoutRes.imageBase64;
        aiCutoutModel = cutoutRes.model;
      }
    } else if (geminiKey && !aiMeta) {
      aiMeta = await geminiAnalyzeGarment(imageBase64, geminiKey).catch(() => null);
    }

    const processed = await processGarmentImage({
      imageBase64: workingImage,
      alreadyCutout,
      pressStrength: aiCutoutModel ? 8 : pressStrength,
      brightnessBoost: aiCutoutModel ? 1.0 : brightnessBoost,
      categoryHint: aiMeta?.category || categoryHint,
      tolerance: aiCutoutModel ? 22 : tolerance,
    });

    res.json({
      ok: true,
      ...processed,
      category: aiMeta?.category || processed.category,
      dominantColorHex: aiMeta?.colorHex || processed.dominantColorHex,
      dominantColorName: aiMeta?.colorName || processed.dominantColorName,
      usedNanoBanana: Boolean(aiCutoutModel),
      nanoBananaModel: aiCutoutModel,
      aiCutoutModel,
      aiMeta,
    });
  } catch (err) {
    console.error('[press-garment]', err);
    res.status(500).json({ error: err.message || 'Garment processing failed' });
  }
});

function mapCutoutLandmarksToStage(lm, cutoutW = 640, cutoutH = 800) {
  const stageAspect = 0.75;
  const imgAspect = cutoutW / Math.max(1, cutoutH);
  if (imgAspect <= stageAspect) return lm;
  const renderedHFrac = stageAspect / imgAspect;
  const yOffset = (1 - renderedHFrac) / 2;
  const mapY = (y) => Number((yOffset + y * renderedHFrac).toFixed(3));
  return {
    headTopY: mapY(lm.headTopY),
    chinY: mapY(lm.chinY),
    shoulderY: mapY(lm.shoulderY),
    waistY: mapY(lm.waistY),
    hipY: mapY(lm.hipY),
    ankleY: mapY(lm.ankleY),
    shoulderWidthRatio: Number(lm.shoulderWidthRatio.toFixed(3)),
    centerX: Number(lm.centerX.toFixed(3)),
  };
}

async function buildServerTransparentModelCutout(imageBase64, geminiKey) {
  const studioRes = await geminiCreateStudioModel(imageBase64, geminiKey);
  if (!studioRes?.ok || !studioRes.imageBase64) {
    return { ok: false, message: studioRes?.message || 'Could not generate studio model cutout.' };
  }
  const processed = await processGarmentImage({
    imageBase64: studioRes.imageBase64,
    alreadyCutout: false,
    pressStrength: 0,
    brightnessBoost: 1.0,
    categoryHint: 'dress',
    tolerance: 18,
  });
  const detected = await geminiDetectModelLandmarks(processed.cutoutUrl, geminiKey).catch(() => null);
  const clamp01 = (n, min, max, fallback) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  const lm = detected || {};
  const baseLandmarks = {
    headTopY: clamp01(lm.headTopY, 0.02, 0.22, 0.06),
    chinY: clamp01(lm.chinY, 0.09, 0.30, 0.17),
    shoulderY: clamp01(lm.shoulderY, 0.14, 0.36, 0.22),
    waistY: clamp01(lm.waistY, 0.32, 0.58, 0.44),
    hipY: clamp01(lm.hipY, 0.40, 0.66, 0.54),
    ankleY: clamp01(lm.ankleY, 0.76, 0.96, 0.90),
    shoulderWidthRatio: clamp01(lm.shoulderWidthRatio, 0.20, 0.46, 0.31),
    centerX: clamp01(lm.centerX, 0.38, 0.62, 0.50),
  };
  const landmarks = mapCutoutLandmarksToStage(baseLandmarks, processed.width || 640, processed.height || 800);
  return {
    ok: true,
    photoUrl: processed.cutoutUrl,
    width: processed.width || 640,
    height: processed.height || 800,
    byteSize: processed.byteSize || processed.cutoutUrl.length,
    landmarks,
    model: studioRes.model,
  };
}

// 3. User Model photo optimization, validation & transparent studio model cutout
app.post('/api/ai/process-model', async (req, res) => {
  try {
    const { imageBase64 } = req.body || {};
    if (!imageBase64) return res.status(400).json({ error: 'imageBase64 is required' });
    const result = await processModelImage({ imageBase64 });
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('[process-model]', err);
    res.status(500).json({ error: err.message || 'Model processing failed' });
  }
});

app.post('/api/ai/cutout-model', async (req, res) => {
  try {
    const { imageBase64 } = req.body || {};
    if (!imageBase64) return res.status(400).json({ ok: false, error: 'imageBase64 is required' });
    const geminiKey = String(req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '').trim();
    if (!geminiKey) {
      return res.status(400).json({ ok: false, error: 'Server Nano Banana key is not configured.' });
    }
    const out = await buildServerTransparentModelCutout(imageBase64, geminiKey);
    if (!out.ok) return res.status(500).json({ ok: false, error: out.message });
    res.json(out);
  } catch (err) {
    console.error('[cutout-model]', err);
    res.status(500).json({ ok: false, error: err.message || 'Model cutout failed' });
  }
});

app.post('/api/ai/validate-model', async (req, res) => {
  try {
    const { imageBase64, autoCutout = true } = req.body || {};
    if (!imageBase64) return res.status(400).json({ ok: false, error: 'imageBase64 is required' });
    const geminiKey = String(req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '').trim();

    const [sharpResult, vision] = await Promise.all([
      validateModelImage({ imageBase64 }),
      geminiKey ? geminiValidateModelPhoto(imageBase64, geminiKey).catch(() => null) : Promise.resolve(null),
    ]);

    if (vision && typeof vision.personDetected === 'boolean') {
      const resCheck = sharpResult.checks.find((c) => c.id === 'resolution') || {
        id: 'resolution',
        label: 'Crisp resolution & sharpness',
        passed: true,
        detail: 'Resolution verified',
      };
      const silhouettePassed = Boolean(vision.personDetected && vision.fullBodyVisible);
      const framingPassed = Boolean(vision.personDetected && vision.standingUpright && vision.wellCentered);
      const lightingPassed = Boolean(vision.lightingGood && vision.sharpFocus);

      const checks = [
        {
          id: 'silhouette',
          label: 'Full-body person (head to toe)',
          passed: silhouettePassed,
          detail:
            vision.silhouetteDetail ||
            (silhouettePassed
              ? 'Full person detected from head to shoes'
              : 'Step back so your full body from head to feet is visible in frame.'),
        },
        {
          id: 'framing',
          label: 'Standing pose & vertical framing',
          passed: framingPassed,
          detail: vision.framingDetail || (framingPassed ? 'Upright full-body portrait framing' : 'Stand upright facing the camera in portrait orientation.'),
        },
        {
          id: 'lighting',
          label: 'Even natural lighting & focus',
          passed: lightingPassed,
          detail: vision.lightingDetail || (lightingPassed ? 'Clear focus and balanced lighting' : 'Improve room lighting and keep the camera steady.'),
        },
        resCheck,
      ];

      const passedCount = checks.filter((c) => c.passed).length;
      const valid = passedCount === checks.length;
      const score = Math.round((passedCount / checks.length) * 100);
      const clamp01 = (n, min, max, fallback) =>
        typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
      const lm = vision.landmarks || {};
      const mergedLandmarks = {
        headTopY: clamp01(lm.headTopY, 0.02, 0.25, sharpResult.processed?.landmarks?.headTopY ?? 0.06),
        chinY: clamp01(lm.chinY, 0.08, 0.35, sharpResult.processed?.landmarks?.chinY ?? 0.17),
        shoulderY: clamp01(lm.shoulderY, 0.12, 0.42, sharpResult.processed?.landmarks?.shoulderY ?? 0.22),
        waistY: clamp01(lm.waistY, 0.30, 0.65, sharpResult.processed?.landmarks?.waistY ?? 0.44),
        hipY: clamp01(lm.hipY, 0.38, 0.72, sharpResult.processed?.landmarks?.hipY ?? 0.54),
        ankleY: clamp01(lm.ankleY, 0.70, 0.98, sharpResult.processed?.landmarks?.ankleY ?? 0.90),
        shoulderWidthRatio: clamp01(lm.shoulderWidthRatio, 0.18, 0.52, sharpResult.processed?.landmarks?.shoulderWidthRatio ?? 0.30),
        centerX: clamp01(lm.centerX, 0.30, 0.70, sharpResult.processed?.landmarks?.centerX ?? 0.50),
      };

      // Automatically cut the user out into a transparent studio model when a person is detected
      if (autoCutout && vision.personDetected && geminiKey) {
        const cutout = await buildServerTransparentModelCutout(imageBase64, geminiKey).catch(() => null);
        if (cutout?.ok) {
          return res.json({
            ok: true,
            valid,
            score,
            usedGemini: true,
            visionModel: vision.model,
            cutoutModel: cutout.model,
            summary: valid
              ? 'Full-body photo verified & cut out into your studio model — ready for try-on.'
              : 'Model cutout created — review the framing notes below or retake for best results.',
            checks,
            processed: {
              photoUrl: cutout.photoUrl,
              width: cutout.width,
              height: cutout.height,
              byteSize: cutout.byteSize,
              landmarks: cutout.landmarks,
            },
          });
        }
      }

      return res.json({
        ok: true,
        valid,
        score,
        usedGemini: true,
        visionModel: vision.model,
        summary: valid
          ? 'Full-body photo verified by Gemini Vision — ready for virtual try-on.'
          : `${checks.length - passedCount} adjustment${checks.length - passedCount === 1 ? '' : 's'} needed for accurate try-on.`,
        checks,
        processed: sharpResult.processed ? { ...sharpResult.processed, landmarks: mergedLandmarks } : null,
      });
    }

    res.json({ ok: true, ...sharpResult });
  } catch (err) {
    console.error('[validate-model]', err);
    res.status(500).json({ ok: false, error: err.message || 'Model validation failed' });
  }
});

// 4. Photorealistic Virtual Try-On (Server Nano Banana Gemini or Hugging Face ZeroGPU)
app.post('/api/ai/try-on', async (req, res) => {
  try {
    const { provider, modelImageBase64, garments, garmentImages, outfitSummary, wearingInstructions, preferredModel, hfSpace } = req.body || {};
    const geminiApiKey = String(req.headers['x-gemini-api-key'] || process.env.GEMINI_API_KEY || '').trim();
    const hfToken = String(req.headers['x-hf-token'] || process.env.HF_TOKEN || '').trim();
    const result = await runVirtualTryOn({
      provider,
      modelImageBase64,
      garments,
      garmentImages,
      outfitSummary,
      wearingInstructions,
      geminiApiKey,
      preferredModel,
      hfToken,
      hfSpace,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 5. AI Outfit Stylist
app.post('/api/ai/style-outfit', (req, res) => {
  try {
    const { garments, occasion } = req.body || {};
    const outfits = composeOutfits(Array.isArray(garments) ? garments : [], occasion || 'All');
    res.json({ ok: true, outfits });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Chrome Extension — Product URL Extractor (SSRF-safe)
app.post('/api/extension/extract-url', async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url || typeof url !== 'string') return res.status(400).json({ error: 'Product URL is required' });
    const safeUrl = await assertSafeExternalUrl(url.trim());

    const pageRes = await fetch(safeUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(9000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AtelierWardrobeBot/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (pageRes.status >= 300 && pageRes.status < 400) {
      return res.status(422).json({ error: 'Target page redirected. Paste the final product URL directly.' });
    }
    if (!pageRes.ok) {
      return res.status(422).json({ error: `Store page returned HTTP ${pageRes.status}. Try using the right-click extension or uploading a screenshot.` });
    }

    const html = await pageRes.text();
    const domain = new URL(safeUrl).hostname.replace(/^www\./, '');
    let title = '';
    let brand = '';
    let priceUsd = 0;
    let imageUrl = '';
    let category = '';

    // Try JSON-LD schema.org/Product
    const ldMatches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1].trim());
        const items = Array.isArray(parsed) ? parsed : parsed['@graph'] ? parsed['@graph'] : [parsed];
        const prod = items.find((i) => i && (i['@type'] === 'Product' || (Array.isArray(i['@type']) && i['@type'].includes('Product'))));
        if (prod) {
          title = title || prod.name || '';
          brand = brand || (typeof prod.brand === 'string' ? prod.brand : prod.brand?.name || '');
          const offer = Array.isArray(prod.offers) ? prod.offers[0] : prod.offers;
          if (offer?.price) priceUsd = parsePriceNumber(offer.price);
          const img = Array.isArray(prod.image) ? prod.image[0] : prod.image;
          imageUrl = imageUrl || (typeof img === 'string' ? img : img?.url || '');
          category = category || prod.category || '';
          break;
        }
      } catch {
        // ignore invalid JSON-LD blocks
      }
    }

    const meta = (name) => {
      const rx = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']+)["']`, 'i');
      const m = html.match(rx);
      if (m) return m[1];
      const rxRev = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${name}["']`, 'i');
      const mr = html.match(rxRev);
      return mr ? mr[1] : '';
    };

    title = title || meta('og:title') || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
    imageUrl = imageUrl || meta('og:image') || meta('twitter:image');
    if (!priceUsd) priceUsd = parsePriceNumber(meta('product:price:amount') || meta('og:price:amount'));
    brand = brand || meta('og:site_name') || domain.split('.')[0];

    if (!imageUrl) {
      return res.status(422).json({ error: 'No product photo detected on that page. Try capturing a screenshot in the Wardrobe Presser instead.' });
    }
    const resolvedImgUrl = new URL(imageUrl, safeUrl).toString();
    const safeImgUrl = await assertSafeExternalUrl(resolvedImgUrl);
    const imgRes = await fetch(safeImgUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(9000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AtelierWardrobeBot/1.0)' },
    });
    if (!imgRes.ok) {
      return res.status(422).json({ error: `Could not fetch product image (HTTP ${imgRes.status}).` });
    }
    const imgBuf = Buffer.from(await imgRes.arrayBuffer());
    const processed = await processGarmentBuffer(imgBuf, {
      alreadyCutout: false,
      pressStrength: 45,
      brightnessBoost: 1.02,
      categoryHint: `${title} ${category}`,
      outputFormat: 'webp',
    });

    res.json({
      ok: true,
      product: {
        title: title.slice(0, 80),
        brand: brand.slice(0, 50),
        storeName: domain,
        sourceUrl: safeUrl,
        priceUsd,
        imageUrl: resolvedImgUrl,
        ...processed,
      },
    });
  } catch (err) {
    res.status(422).json({ error: err.message || 'Unable to extract product from URL.' });
  }
});

// 7. Chrome Extension Auth Token & Live Closet Sync (header auth only — no query-string token exposure)
app.set('trust proxy', 1);

app.post('/api/extension/token', async (req, res) => {
  try {
    const decoded = await verifyFirebaseBearer(req);
    if (!decoded) return res.status(401).json({ error: 'Sign in required to generate a Chrome Extension sync key.' });
    const tokenObj = await createExtensionToken(decoded.uid, req.body?.label || 'Chrome Extension');
    res.json({ ok: true, ...tokenObj });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/extension/sync', async (req, res) => {
  try {
    if (req.query.demo === '1') {
      const data = await getExtensionSyncData(null, true);
      return res.json({ ok: true, ...data });
    }
    const extToken = req.headers['x-extension-token'] || '';
    let uid = null;
    if (extToken) {
      uid = await resolveExtensionToken(String(extToken));
      if (!uid) return res.status(401).json({ error: 'Invalid or revoked extension sync key.' });
    } else {
      const decoded = await verifyFirebaseBearer(req);
      uid = decoded?.uid || null;
    }
    const data = await getExtensionSyncData(uid, !uid);
    res.json({ ok: true, ...data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/extension/wishlist', async (req, res) => {
  try {
    const extToken = req.headers['x-extension-token'] || '';
    let uid = null;
    if (extToken) {
      uid = await resolveExtensionToken(String(extToken));
    } else {
      const decoded = await verifyFirebaseBearer(req);
      uid = decoded?.uid || null;
    }
    if (!uid) return res.status(401).json({ error: 'Connect your ATELIER sync key to save wishlist items.' });
    const saved = await saveWishlistGarment(uid, req.body || {});
    res.json({ ok: true, garment: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 8. Download Chrome Extension ZIP stamped with live origin
app.get('/api/extension/download', (req, res) => {
  const baseUrl = getBaseUrl(req);
  streamExtensionZip(res, baseUrl);
});

// 9. Referral Tracking & Redirect Engine (rate-limited, public garments only, allowlisted events)
const referralRateMap = new Map();
const SAFE_DOC_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

function isReferralRateLimited(ip, garmentId) {
  const now = Date.now();
  const key = `${ip}:${garmentId}`;
  const last = referralRateMap.get(key) || 0;
  if (now - last < 5000) return true;
  if (referralRateMap.size > 5000) {
    for (const [k, ts] of referralRateMap) {
      if (now - ts >= 5000) referralRateMap.delete(k);
    }
  }
  referralRateMap.set(key, now);
  return false;
}

app.post('/api/referrals/track', async (req, res) => {
  try {
    const { garmentId, eventType } = req.body || {};
    if (typeof garmentId !== 'string' || !SAFE_DOC_ID_RE.test(garmentId)) {
      return res.status(400).json({ error: 'Valid garmentId is required' });
    }
    if (eventType !== 'try_on' && eventType !== 'shop_click') {
      return res.status(400).json({ error: 'Invalid eventType' });
    }
    if (isReferralRateLimited(req.ip || 'unknown', garmentId)) {
      return res.json({ ok: true, throttled: true });
    }
    const recorded = await recordReferralEvent({ garmentId, eventType });
    if (!recorded) return res.status(404).json({ error: 'Public garment not found' });
    res.json({ ok: true, eventId: recorded.event.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/r/:garmentId', async (req, res) => {
  try {
    const garmentId = String(req.params.garmentId || '');
    if (!SAFE_DOC_ID_RE.test(garmentId)) {
      return res.redirect(302, '/?tab=marketplace');
    }
    let garment = await getGarmentById(garmentId);
    if (!garment || garment.isPublic !== true) {
      return res.redirect(302, '/?tab=marketplace');
    }
    if (!isReferralRateLimited(req.ip || 'unknown', garmentId)) {
      const recorded = await recordReferralEvent({ garmentId, eventType: 'shop_click' });
      garment = recorded?.garment || garment;
    }
    if (!garment.sourceUrl || !/^https:\/\//i.test(garment.sourceUrl)) {
      return res.redirect(302, '/?tab=marketplace');
    }
    const target = new URL(garment.sourceUrl);
    const refHandle = String(garment.creatorHandle || 'studio').replace(/[^a-z0-9._-]/gi, '').slice(0, 32) || 'studio';
    target.searchParams.set('ref', `atelier-${refHandle}`);
    return res.redirect(302, target.toString());
  } catch {
    return res.redirect(302, '/?tab=marketplace');
  }
});

// Static assets, marketing landing page, & built Vite SPA
app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets'), { maxAge: '7d' }));
const LANDING_DIR = path.join(ROOT_DIR, 'landing');
if (fs.existsSync(LANDING_DIR)) {
  app.use('/landing', express.static(LANDING_DIR, { maxAge: '1h' }));
}
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    })
  );
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API route not found' });
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} else {
  app.get('/', (req, res) => res.send('ATELIER server running. Run npm run build to compile the UI.'));
}

app.listen(PORT, HOST, () => {
  console.log(`ATELIER listening on http://localhost:${PORT}`);
});
