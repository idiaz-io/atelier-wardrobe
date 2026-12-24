import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { SEED_GARMENTS, SEED_LOOKS, SEED_PROFILES, STUDIO_MODELS } from './seedData.js';

const ROOT_DIR = process.cwd();
const FIREBASE_CFG_PATH = path.join(ROOT_DIR, 'firebase-applet-config.json');

let mode = 'local';
let firebaseConfig = null;
let adminApp = null;
let db = null;
let adminAuth = null;
let seeded = false;

export function initStorage() {
  if (fs.existsSync(FIREBASE_CFG_PATH)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(FIREBASE_CFG_PATH, 'utf8'));
      if (cfg.projectId && cfg.firestoreDatabaseId) {
        firebaseConfig = cfg;
        adminApp =
          getApps()[0] ||
          initializeApp({
            projectId: cfg.projectId,
          });
        db = getFirestore(adminApp, cfg.firestoreDatabaseId);
        adminAuth = getAuth(adminApp);
        mode = 'firebase';
        console.log(`[storage] Firebase Admin initialized (${cfg.projectId} / ${cfg.firestoreDatabaseId})`);
        return;
      }
    } catch (err) {
      console.warn('[storage] Failed reading firebase-applet-config.json:', err.message);
    }
  }
  mode = 'local';
  console.log('[storage] Running with local file store fallback.');
}

export function getStorageInfo() {
  return {
    mode,
    projectId: firebaseConfig?.projectId || null,
    databaseId: firebaseConfig?.firestoreDatabaseId || null,
    seeded,
  };
}

export async function seedShowcaseIfEmpty() {
  if (mode !== 'firebase' || !db) return;
  try {
    // Always verify /handles reservations exist for seeded featured creators (even on pre-seeded DBs)
    for (const p of SEED_PROFILES) {
      const hRef = db.collection('handles').doc(p.handle);
      const hSnap = await hRef.get();
      if (!hSnap.exists) {
        await hRef.set({ ownerId: p.id, createdAt: p.createdAt || Date.now() });
      } else if (hSnap.data()?.ownerId !== p.id) {
        console.warn(`[storage] Handle collision warning for ${p.handle}`);
      }
    }

    const markerSnap = await db.collection('profiles').doc('creator_elena').get();
    if (markerSnap.exists) {
      seeded = true;
      return;
    }
    const batch = db.batch();
    for (const p of SEED_PROFILES) {
      batch.set(db.collection('profiles').doc(p.id), p, { merge: true });
    }
    for (const g of SEED_GARMENTS) {
      batch.set(db.collection('garments').doc(g.id), g, { merge: true });
    }
    for (const l of SEED_LOOKS) {
      batch.set(db.collection('looks').doc(l.id), l, { merge: true });
    }
    const demoEvents = [
      { id: 'ref_seed_1', garmentId: 'g_trench_camel', garmentTitle: 'Double-Breasted Wool Trench', creatorId: 'creator_elena', creatorHandle: 'elena.v', eventType: 'try_on', priceUsd: 980, createdAt: Date.now() - 86400000 * 3 },
      { id: 'ref_seed_2', garmentId: 'g_trench_camel', garmentTitle: 'Double-Breasted Wool Trench', creatorId: 'creator_elena', creatorHandle: 'elena.v', eventType: 'shop_click', priceUsd: 980, createdAt: Date.now() - 86400000 * 2 },
      { id: 'ref_seed_3', garmentId: 'g_leather_espresso', garmentTitle: 'Espresso Calfskin Leather Bomber', creatorId: 'creator_marcus', creatorHandle: 'marcus.k', eventType: 'shop_click', priceUsd: 1150, createdAt: Date.now() - 86400000 * 2 },
      { id: 'ref_seed_4', garmentId: 'g_chore_olive', garmentTitle: 'Olive Twill Utility Chore Jacket', creatorId: 'creator_sora', creatorHandle: 'sora.t', eventType: 'try_on', priceUsd: 465, createdAt: Date.now() - 86400000 },
    ];
    for (const ev of demoEvents) {
      batch.set(db.collection('referralEvents').doc(ev.id), ev, { merge: true });
    }
    await batch.commit();
    seeded = true;
    console.log('[storage] Seeded showcase profiles, handles, garments, and lookbooks into Firestore.');
  } catch (err) {
    console.warn('[storage] Seed check skipped/failed:', err.message);
  }
}

export async function verifyFirebaseBearer(req) {
  if (mode !== 'firebase' || !adminAuth) {
    return null;
  }
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch (err) {
    console.warn('[auth] verifyIdToken failed:', err.message);
    return null;
  }
}

const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;
const SAFE_HTTPS_RE = /^https:\/\/[^\s/@"'<>\\]+([/?#][^\s"'<>]*)?$/i;
const SAFE_ASSET_RE = /^\/assets\/([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const SAFE_DATA_IMG_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isValidDocId(id) {
  return typeof id === 'string' && SAFE_ID_RE.test(id);
}

export async function getGarmentById(garmentId) {
  if (!isValidDocId(garmentId)) return null;
  if (mode === 'firebase' && db) {
    try {
      const snap = await db.collection('garments').doc(garmentId).get();
      if (snap.exists) return { id: snap.id, ...snap.data() };
    } catch (err) {
      console.warn('[storage] getGarmentById error:', err.message);
    }
  }
  return SEED_GARMENTS.find((g) => g.id === garmentId) || null;
}

export async function recordReferralEvent({ garmentId, eventType }) {
  if (!isValidDocId(garmentId)) return null;
  const safeType = eventType === 'shop_click' ? 'shop_click' : eventType === 'try_on' ? 'try_on' : null;
  if (!safeType) return null;
  const garment = await getGarmentById(garmentId);
  // Enforce public visibility server-side so private/wishlist IDs cannot be probed or polluted
  if (!garment || garment.isPublic !== true) return null;

  const eventId = `ref_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const docData = {
    id: eventId,
    garmentId: garment.id,
    garmentTitle: String(garment.title || 'Wardrobe Piece').slice(0, 80),
    creatorId: String(garment.ownerId || 'creator_elena'),
    creatorHandle: String(garment.creatorHandle || '').slice(0, 32),
    eventType: safeType,
    priceUsd: Math.max(0, Math.min(50000, Number(garment.priceUsd || 0))),
    createdAt: Date.now(),
  };

  if (mode === 'firebase' && db) {
    await db.collection('referralEvents').doc(eventId).set(docData);
  }
  return { event: docData, garment };
}

export async function createExtensionToken(uid, label = 'Chrome Extension') {
  if (!uid) throw new Error('Authenticated user required');
  const rawToken = `atl_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  if (mode === 'firebase' && db) {
    await db.collection('extensionTokens').doc(tokenHash).set({
      uid,
      label: String(label).slice(0, 60),
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
      revoked: false,
    });
  }
  return { token: rawToken, label, createdAt: Date.now() };
}

export async function resolveExtensionToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
  if (mode === 'firebase' && db) {
    const snap = await db.collection('extensionTokens').doc(tokenHash).get();
    if (!snap.exists) return null;
    const data = snap.data();
    if (data.revoked) return null;
    await db.collection('extensionTokens').doc(tokenHash).update({ lastUsedAt: Date.now() }).catch(() => {});
    return data.uid;
  }
  return null;
}

export async function getExtensionSyncData(uid, demo = false) {
  if (demo || !uid || mode !== 'firebase' || !db) {
    return {
      isDemo: true,
      model: STUDIO_MODELS[0],
      garments: SEED_GARMENTS.map((g) => ({
        id: g.id,
        title: g.title,
        brand: g.brand,
        category: g.category,
        colorHex: g.colorHex,
        colorName: g.colorName,
        priceUsd: g.priceUsd,
        storeName: g.storeName,
        cutoutUrl: g.cutoutUrl,
        fitAdjust: g.fitAdjust,
      })),
    };
  }

  const [modelSnap, garmentSnap] = await Promise.all([
    db.collection('userModels').doc(uid).get(),
    db.collection('garments').where('ownerId', '==', uid).limit(100).get(),
  ]);

  const userModel = modelSnap.exists ? { id: modelSnap.id, ...modelSnap.data() } : STUDIO_MODELS[0];
  const userGarments = garmentSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const combined = userGarments.length >= 2 ? userGarments : [...userGarments, ...SEED_GARMENTS];

  return {
    isDemo: false,
    model: userModel,
    garments: combined.map((g) => ({
      id: g.id,
      title: g.title,
      brand: g.brand,
      category: g.category,
      colorHex: g.colorHex,
      colorName: g.colorName,
      priceUsd: g.priceUsd,
      storeName: g.storeName,
      cutoutUrl: g.cutoutUrl,
      fitAdjust: g.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: g.category === 'top' },
    })),
  };
}

function validateCutoutImage(raw) {
  const val = String(raw || '').trim();
  if (!val) throw new Error('cutoutUrl is required.');
  if (val.length > 360000) throw new Error('Image cutout exceeds maximum allowed size (360 KB).');
  if (SAFE_DATA_IMG_RE.test(val) || (SAFE_ASSET_RE.test(val) && !val.includes('..')) || SAFE_HTTPS_RE.test(val)) {
    return val;
  }
  throw new Error('Invalid cutoutUrl format.');
}

function validateFitAdjust(raw) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const clamp = (n, min, max, fallback) => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  };
  return {
    scale: clamp(f.scale, 0.5, 2.0, 1.0),
    offsetX: clamp(f.offsetX, -0.5, 0.5, 0),
    offsetY: clamp(f.offsetY, -0.5, 0.5, 0),
    tuck: Boolean(f.tuck),
  };
}

export async function saveWishlistGarment(uid, garmentData) {
  if (mode !== 'firebase' || !db) {
    throw new Error('Wishlist persistence requires an active cloud account.');
  }
  // Never trust creatorHandle from request body — derive strictly from server-side verified profile
  const profileSnap = await db.collection('profiles').doc(uid).get();
  const verifiedHandle = profileSnap.exists ? String(profileSnap.data()?.handle || '') : '';

  const cutoutUrl = validateCutoutImage(garmentData.cutoutUrl);
  const rawSource = String(garmentData.sourceUrl || '').trim();
  const sourceUrl = rawSource && SAFE_HTTPS_RE.test(rawSource) && rawSource.length <= 512 ? rawSource : '';
  const rawPrice = Number(garmentData.priceUsd);
  const priceUsd = Number.isFinite(rawPrice) ? Math.max(0, Math.min(50000, Math.round(rawPrice))) : 0;
  const rawScore = Number(garmentData.pressedScore);
  const pressedScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 95;
  const title = String(garmentData.title || 'Saved Store Piece').trim().slice(0, 80) || 'Saved Store Piece';

  const id = `g_ext_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const now = Date.now();
  const docObj = {
    id,
    ownerId: uid,
    creatorHandle: verifiedHandle,
    title,
    brand: String(garmentData.brand || 'Online Store').trim().slice(0, 60),
    category: ['outerwear', 'top', 'bottom', 'dress', 'footwear', 'headwear', 'accessory'].includes(garmentData.category)
      ? garmentData.category
      : 'outerwear',
    colorHex: /^#[0-9a-fA-F]{6}$/.test(garmentData.colorHex || '') ? garmentData.colorHex : '#4A4B4E',
    colorName: String(garmentData.colorName || 'Charcoal').trim().slice(0, 32),
    season: 'All-Season',
    priceUsd,
    storeName: String(garmentData.storeName || 'Browser Find').trim().slice(0, 60),
    sourceUrl,
    size: String(garmentData.size || 'M').trim().slice(0, 24),
    fitNotes: String(garmentData.fitNotes || 'Captured via ATELIER Chrome Extension.').trim().slice(0, 320),
    cutoutUrl,
    originalUrl: '',
    pressedScore,
    fitAdjust: validateFitAdjust(garmentData.fitAdjust),
    isPublic: false,
    isFeatured: false,
    isWishlist: true,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection('garments').doc(id).set(docObj);
  return docObj;
}

export async function getPublicCreatorsAndCounts() {
  if (mode !== 'firebase' || !db) {
    return { profiles: SEED_PROFILES, garments: SEED_GARMENTS, looks: SEED_LOOKS };
  }
  const [pSnap, gSnap, lSnap] = await Promise.all([
    db.collection('profiles').where('isPublicCloset', '==', true).limit(50).get(),
    db.collection('garments').where('isPublic', '==', true).limit(120).get(),
    db.collection('looks').where('isPublic', '==', true).limit(50).get(),
  ]);
  return {
    profiles: pSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    garments: gSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    looks: lSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}
