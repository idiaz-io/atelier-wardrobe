import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { initializeApp, getApps } from 'firebase-admin/app';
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
  // Always load public Firebase client config so /mobile-auth Google Sign-In works in both cloud and local modes
  if (fs.existsSync(FIREBASE_CFG_PATH)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(FIREBASE_CFG_PATH, 'utf8'));
      if (cfg.projectId) firebaseConfig = cfg;
    } catch (err) {
      console.warn('[storage] Failed reading firebase-applet-config.json:', err.message);
    }
  }

  if (!process.env.LOCAL_STORAGE_ONLY && firebaseConfig?.projectId && firebaseConfig?.firestoreDatabaseId) {
    try {
      adminApp =
        getApps()[0] ||
        initializeApp({
          projectId: firebaseConfig.projectId,
        });
      db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
      adminAuth = getAuth(adminApp);
      mode = 'firebase';
      console.log(`[storage] Firebase Admin initialized (${firebaseConfig.projectId} / ${firebaseConfig.firestoreDatabaseId})`);
      return;
    } catch (err) {
      console.warn('[storage] Firebase Admin init failed, falling back to local store:', err.message);
    }
  }
  mode = 'local';
  loadLocalStoreFromDisk();
  console.log('[storage] Running with persistent local file store + Firebase Auth bridge.');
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

// ============================================================================
// Multi-User Auth (Email/Password + Firebase Google Bridge) & Personal Closet
// ============================================================================

const LOCAL_STORE_PATH = path.join(ROOT_DIR, 'data', 'local-store.json');

const localStore = {
  accounts: new Map(), // emailLower -> account doc
  sessions: new Map(), // tokenHash -> session doc
  codes: new Map(), // codeHash -> { uid, email, displayName, photoURL, handle, expiresAt }
  profiles: new Map(), // uid -> profile
  models: new Map(), // uid -> userModel
  garments: new Map(), // id -> garment
  looks: new Map(), // id -> look
  prefs: new Map(), // uid -> { fitOverrides }
};

function loadLocalStoreFromDisk() {
  try {
    if (!fs.existsSync(LOCAL_STORE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8'));
    for (const key of ['accounts', 'sessions', 'profiles', 'models', 'garments', 'looks', 'prefs']) {
      if (Array.isArray(raw?.[key])) {
        localStore[key] = new Map(raw[key]);
      }
    }
    console.log(`[storage] Restored local store (${localStore.profiles.size} users, ${localStore.garments.size} garments).`);
  } catch (err) {
    console.warn('[storage] Could not load local store from disk:', err.message);
  }
}

function saveLocalStoreToDisk() {
  if (mode === 'firebase') return;
  try {
    fs.mkdirSync(path.dirname(LOCAL_STORE_PATH), { recursive: true });
    const snapshot = {
      accounts: [...localStore.accounts.entries()],
      sessions: [...localStore.sessions.entries()],
      profiles: [...localStore.profiles.entries()],
      models: [...localStore.models.entries()],
      garments: [...localStore.garments.entries()],
      looks: [...localStore.looks.entries()],
      prefs: [...localStore.prefs.entries()],
    };
    const tmpPath = `${LOCAL_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
    fs.renameSync(tmpPath, LOCAL_STORE_PATH);
  } catch (err) {
    console.warn('[storage] Could not save local store to disk:', err.message);
  }
}

const VALID_CATEGORIES = ['outerwear', 'top', 'bottom', 'dress', 'footwear', 'headwear', 'accessory'];
const VALID_SILHOUETTES = ['fitted', 'tailored', 'relaxed', 'oversized', 'baggy', 'wide-leg', 'cropped'];
const VALID_LENGTHS = ['cropped', 'regular', 'long', 'full-puddle'];

export function getPublicFirebaseConfig() {
  return firebaseConfig || null;
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function hashPassword(password, saltHex = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), saltHex, 64).toString('hex');
  return `${saltHex}:${derived}`;
}

function verifyPasswordHash(password, stored) {
  const [saltHex, expectedHex] = String(stored || '').split(':');
  if (!saltHex || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(String(password), saltHex, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function sanitizeHandle(seed) {
  const base = String(seed || 'member')
    .toLowerCase()
    .replace(/@.*$/, '')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .slice(0, 20);
  const clean = base.length >= 2 ? base : 'atelier';
  return `${clean}_${crypto.randomBytes(2).toString('hex')}`;
}

async function ensureUserProfile({ uid, email, displayName, photoURL }) {
  const now = Date.now();
  const safeName = String(displayName || email?.split('@')[0] || 'ATELIER Member').trim().slice(0, 64) || 'ATELIER Member';
  const safeAvatar = photoURL && SAFE_HTTPS_RE.test(photoURL) ? photoURL.slice(0, 512) : '';

  if (mode === 'firebase' && db) {
    const ref = db.collection('profiles').doc(uid);
    const snap = await ref.get();
    if (snap.exists) {
      return { id: snap.id, ...snap.data() };
    }
    const handle = sanitizeHandle(displayName || email || uid);
    const profile = {
      id: uid,
      handle,
      displayName: safeName,
      bio: '',
      avatarUrl: safeAvatar,
      styleTags: [],
      isPublicCloset: false,
      createdAt: now,
      updatedAt: now,
    };
    await Promise.all([
      ref.set(profile, { merge: true }),
      db.collection('handles').doc(handle).set({ ownerId: uid, createdAt: now }, { merge: true }),
    ]);
    return profile;
  }

  if (localStore.profiles.has(uid)) return localStore.profiles.get(uid);
  const handle = sanitizeHandle(displayName || email || uid);
  const profile = {
    id: uid,
    handle,
    displayName: safeName,
    bio: '',
    avatarUrl: safeAvatar,
    styleTags: [],
    isPublicCloset: false,
    createdAt: now,
    updatedAt: now,
  };
  localStore.profiles.set(uid, profile);
  saveLocalStoreToDisk();
  return profile;
}

async function createSessionForUser({ uid, email, displayName, photoURL, handle }) {
  const rawToken = `atl_sess_${crypto.randomBytes(28).toString('hex')}`;
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const sessionDoc = {
    uid,
    email: String(email || ''),
    displayName: String(displayName || ''),
    photoURL: String(photoURL || ''),
    handle: String(handle || ''),
    createdAt: now,
    expiresAt: now + 90 * 24 * 60 * 60 * 1000,
    revoked: false,
  };

  if (mode === 'firebase' && db) {
    await db.collection('mobileSessions').doc(tokenHash).set(sessionDoc);
  } else {
    localStore.sessions.set(tokenHash, sessionDoc);
    saveLocalStoreToDisk();
  }

  return {
    token: rawToken,
    user: {
      uid,
      email: sessionDoc.email,
      displayName: sessionDoc.displayName,
      photoURL: sessionDoc.photoURL,
      handle: sessionDoc.handle,
    },
  };
}

export async function signUpWithEmailPassword({ email, password, displayName }) {
  const emailLower = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
    throw new Error('Please enter a valid email address.');
  }
  const pass = String(password || '');
  if (pass.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const emailHash = hashToken(emailLower);
  const name = String(displayName || emailLower.split('@')[0]).trim().slice(0, 64);

  if (mode === 'firebase' && db && adminAuth) {
    const accRef = db.collection('userAccounts').doc(emailHash);
    const existingAcc = await accRef.get();
    if (existingAcc.exists) {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }
    let fbUser;
    try {
      fbUser = await adminAuth.getUserByEmail(emailLower);
      await adminAuth.updateUser(fbUser.uid, { password: pass, ...(name ? { displayName: name } : {}) });
    } catch {
      fbUser = await adminAuth.createUser({ email: emailLower, password: pass, displayName: name });
    }
    const uid = fbUser.uid;
    await accRef.set({
      uid,
      email: emailLower,
      displayName: name,
      passwordHash: hashPassword(pass),
      createdAt: Date.now(),
    });
    const profile = await ensureUserProfile({ uid, email: emailLower, displayName: name, photoURL: fbUser.photoURL || '' });
    return createSessionForUser({
      uid,
      email: emailLower,
      displayName: profile.displayName,
      photoURL: profile.avatarUrl,
      handle: profile.handle,
    });
  }

  if (localStore.accounts.has(emailHash)) {
    throw new Error('An account with this email already exists. Please sign in instead.');
  }
  const uid = `u_${crypto.randomBytes(10).toString('hex')}`;
  localStore.accounts.set(emailHash, {
    uid,
    email: emailLower,
    displayName: name,
    passwordHash: hashPassword(pass),
    createdAt: Date.now(),
  });
  saveLocalStoreToDisk();
  const profile = await ensureUserProfile({ uid, email: emailLower, displayName: name, photoURL: '' });
  return createSessionForUser({
    uid,
    email: emailLower,
    displayName: profile.displayName,
    photoURL: profile.avatarUrl,
    handle: profile.handle,
  });
}

export async function signInWithEmailPassword({ email, password }) {
  const emailLower = String(email || '').trim().toLowerCase();
  const pass = String(password || '');
  if (!emailLower || !pass) {
    throw new Error('Email and password are required.');
  }
  const emailHash = hashToken(emailLower);

  if (mode === 'firebase' && db) {
    const accSnap = await db.collection('userAccounts').doc(emailHash).get();
    if (accSnap.exists) {
      const acc = accSnap.data();
      if (!verifyPasswordHash(pass, acc.passwordHash)) {
        throw new Error('Incorrect email or password.');
      }
      const profile = await ensureUserProfile({
        uid: acc.uid,
        email: emailLower,
        displayName: acc.displayName,
        photoURL: '',
      });
      return createSessionForUser({
        uid: acc.uid,
        email: emailLower,
        displayName: profile.displayName,
        photoURL: profile.avatarUrl,
        handle: profile.handle,
      });
    }

    // Fallback: verify against Firebase Identity Toolkit if user signed up via Firebase Auth directly
    if (firebaseConfig?.apiKey) {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailLower, password: pass, returnSecureToken: true }),
        }
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.localId) {
        const profile = await ensureUserProfile({
          uid: data.localId,
          email: emailLower,
          displayName: data.displayName || emailLower.split('@')[0],
          photoURL: data.profilePicture || '',
        });
        return createSessionForUser({
          uid: data.localId,
          email: emailLower,
          displayName: profile.displayName,
          photoURL: profile.avatarUrl,
          handle: profile.handle,
        });
      }
    }
    throw new Error('Incorrect email or password.');
  }

  const acc = localStore.accounts.get(emailHash);
  if (!acc || !verifyPasswordHash(pass, acc.passwordHash)) {
    throw new Error('Incorrect email or password.');
  }
  const profile = await ensureUserProfile({ uid: acc.uid, email: emailLower, displayName: acc.displayName, photoURL: '' });
  return createSessionForUser({
    uid: acc.uid,
    email: emailLower,
    displayName: profile.displayName,
    photoURL: profile.avatarUrl,
    handle: profile.handle,
  });
}

async function verifyFirebaseIdTokenPortable(idToken) {
  const token = String(idToken || '').trim();
  if (!token) throw new Error('Firebase ID token is required.');

  if (mode === 'firebase' && adminAuth) {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      name: decoded.name || decoded.email?.split('@')[0] || 'ATELIER Member',
      picture: decoded.picture || '',
    };
  }

  if (!firebaseConfig?.apiKey) {
    throw new Error('Firebase Auth configuration is missing on the backend.');
  }
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    }
  );
  const data = await resp.json().catch(() => null);
  const fbUser = resp.ok && Array.isArray(data?.users) ? data.users[0] : null;
  if (!fbUser?.localId) {
    throw new Error(data?.error?.message || 'Could not verify Google sign-in token.');
  }
  return {
    uid: fbUser.localId,
    email: fbUser.email || '',
    name: fbUser.displayName || fbUser.email?.split('@')[0] || 'ATELIER Member',
    picture: fbUser.photoUrl || '',
  };
}

export async function createMobileAuthCodeFromFirebaseToken(idToken) {
  const decoded = await verifyFirebaseIdTokenPortable(idToken);
  const profile = await ensureUserProfile({
    uid: decoded.uid,
    email: decoded.email || '',
    displayName: decoded.name || decoded.email?.split('@')[0] || 'ATELIER Member',
    photoURL: decoded.picture || '',
  });
  const code = `atl_code_${crypto.randomBytes(20).toString('hex')}`;
  const codeHash = hashToken(code);
  const payload = {
    uid: decoded.uid,
    email: decoded.email || '',
    displayName: profile.displayName,
    photoURL: profile.avatarUrl || decoded.picture || '',
    handle: profile.handle,
    expiresAt: Date.now() + 3 * 60 * 1000,
    used: false,
  };
  if (mode === 'firebase' && db) {
    await db.collection('mobileAuthCodes').doc(codeHash).set(payload);
  } else {
    localStore.codes.set(codeHash, payload);
  }
  return { code };
}

export async function redeemMobileAuthCode(code) {
  const codeHash = hashToken(String(code || '').trim());
  if (mode === 'firebase' && db) {
    const ref = db.collection('mobileAuthCodes').doc(codeHash);
    const snap = await ref.get();
    if (!snap.exists) throw new Error('Sign-in link expired or invalid. Please try again.');
    const data = snap.data();
    await ref.delete().catch(() => {});
    if (data.used || Date.now() > data.expiresAt) {
      throw new Error('Sign-in link expired. Please try again.');
    }
    return createSessionForUser(data);
  }
  const data = localStore.codes.get(codeHash);
  localStore.codes.delete(codeHash);
  if (!data || Date.now() > data.expiresAt) {
    throw new Error('Sign-in link expired. Please try again.');
  }
  return createSessionForUser(data);
}

export async function verifyAuthUser(req) {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  if (token.startsWith('atl_sess_')) {
    const tokenHash = hashToken(token);
    if (mode === 'firebase' && db) {
      const snap = await db.collection('mobileSessions').doc(tokenHash).get();
      if (!snap.exists) return null;
      const s = snap.data();
      if (s.revoked || (s.expiresAt && Date.now() > s.expiresAt)) return null;
      return {
        uid: s.uid,
        email: s.email || '',
        displayName: s.displayName || '',
        photoURL: s.photoURL || '',
        handle: s.handle || '',
      };
    }
    const s = localStore.sessions.get(tokenHash);
    if (!s || s.revoked || (s.expiresAt && Date.now() > s.expiresAt)) return null;
    return {
      uid: s.uid,
      email: s.email || '',
      displayName: s.displayName || '',
      photoURL: s.photoURL || '',
      handle: s.handle || '',
    };
  }

  // Standard Firebase ID Token (from web app)
  const decoded = await verifyFirebaseBearer(req);
  if (!decoded) return null;
  const profile = await ensureUserProfile({
    uid: decoded.uid,
    email: decoded.email || '',
    displayName: decoded.name || '',
    photoURL: decoded.picture || '',
  });
  return {
    uid: decoded.uid,
    email: decoded.email || '',
    displayName: profile.displayName,
    photoURL: profile.avatarUrl,
    handle: profile.handle,
  };
}

export async function revokeSessionToken(req) {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return;
  const token = header.slice(7).trim();
  if (!token.startsWith('atl_sess_')) return;
  const tokenHash = hashToken(token);
  if (mode === 'firebase' && db) {
    await db.collection('mobileSessions').doc(tokenHash).delete().catch(() => {});
  } else {
    localStore.sessions.delete(tokenHash);
    saveLocalStoreToDisk();
  }
}

async function compressDataUrlForFirestore(rawUrl, maxChars = 310000, maxDim = 960) {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (!val.startsWith('data:image/')) {
    if ((SAFE_ASSET_RE.test(val) && !val.includes('..')) || SAFE_HTTPS_RE.test(val)) return val;
    throw new Error('Invalid image URL format.');
  }
  if (val.length <= maxChars) return val;
  const match = val.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) throw new Error('Invalid base64 image.');
  const buf = Buffer.from(match[2], 'base64');
  for (const quality of [80, 68, 56]) {
    const out = await sharp(buf)
      .rotate()
      .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true })
      .webp({ quality, alphaQuality: 88, effort: 4 })
      .toBuffer();
    const candidate = `data:image/webp;base64,${out.toString('base64')}`;
    if (candidate.length <= maxChars) return candidate;
  }
  throw new Error('Image is too large to store in cloud closet.');
}

export async function getUserCloset(uid) {
  if (mode === 'firebase' && db) {
    const [profileSnap, modelSnap, garmentSnap, lookSnap, prefSnap] = await Promise.all([
      db.collection('profiles').doc(uid).get(),
      db.collection('userModels').doc(uid).get(),
      db.collection('garments').where('ownerId', '==', uid).limit(200).get(),
      db.collection('looks').where('ownerId', '==', uid).limit(100).get(),
      db.collection('userPreferences').doc(uid).get(),
    ]);

    const garments = garmentSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const savedLooks = lookSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    return {
      profile: profileSnap.exists ? { id: profileSnap.id, ...profileSnap.data() } : null,
      model: modelSnap.exists ? { id: modelSnap.id, ...modelSnap.data() } : null,
      garments,
      savedLooks,
      fitOverrides: prefSnap.exists ? prefSnap.data()?.fitOverrides || {} : {},
    };
  }

  return {
    profile: localStore.profiles.get(uid) || null,
    model: localStore.models.get(uid) || null,
    garments: [...localStore.garments.values()]
      .filter((g) => g.ownerId === uid)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    savedLooks: [...localStore.looks.values()]
      .filter((l) => l.ownerId === uid)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    fitOverrides: localStore.prefs.get(uid)?.fitOverrides || {},
  };
}

export async function saveUserModelDoc(uid, payload) {
  const photoUrl = await compressDataUrlForFirestore(payload.photoUrl, 360000, 960);
  if (!photoUrl) throw new Error('photoUrl is required.');
  const lm = payload.landmarks && typeof payload.landmarks === 'object' ? payload.landmarks : {};
  const clampN = (v, min, max, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
  };
  const docObj = {
    id: uid,
    ownerId: uid,
    label: String(payload.label || 'My Model').trim().slice(0, 50),
    photoUrl,
    heightCm: Math.round(clampN(payload.heightCm, 120, 230, 172)),
    bodyFit: ['Tailored', 'Relaxed', 'Oversized'].includes(payload.bodyFit) ? payload.bodyFit : 'Tailored',
    templateId: String(payload.templateId || '').slice(0, 40),
    landmarks: {
      headTopY: clampN(lm.headTopY, 0.01, 0.25, 0.06),
      chinY: clampN(lm.chinY, 0.08, 0.35, 0.17),
      shoulderY: clampN(lm.shoulderY, 0.12, 0.42, 0.22),
      waistY: clampN(lm.waistY, 0.30, 0.65, 0.44),
      hipY: clampN(lm.hipY, 0.38, 0.72, 0.54),
      ankleY: clampN(lm.ankleY, 0.70, 0.98, 0.90),
      shoulderWidthRatio: clampN(lm.shoulderWidthRatio, 0.12, 0.60, 0.31),
      centerX: clampN(lm.centerX, 0.25, 0.75, 0.50),
    },
    updatedAt: Date.now(),
  };

  if (mode === 'firebase' && db) {
    await db.collection('userModels').doc(uid).set(docObj, { merge: true });
  } else {
    localStore.models.set(uid, docObj);
    saveLocalStoreToDisk();
  }
  return docObj;
}

export async function saveUserGarmentDoc(uid, garmentData) {
  const cutoutUrl = await compressDataUrlForFirestore(garmentData.cutoutUrl, 340000, 860);
  if (!cutoutUrl) throw new Error('cutoutUrl is required.');

  let verifiedHandle = '';
  if (mode === 'firebase' && db) {
    const pSnap = await db.collection('profiles').doc(uid).get();
    if (pSnap.exists) verifiedHandle = String(pSnap.data()?.handle || '');
  } else {
    verifiedHandle = localStore.profiles.get(uid)?.handle || '';
  }

  const rawId = String(garmentData.id || '').trim();
  const id = rawId && isValidDocId(rawId) && rawId.startsWith('g_')
    ? rawId
    : `g_u_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  const now = Date.now();
  const category = VALID_CATEGORIES.includes(garmentData.category) ? garmentData.category : 'outerwear';
  const silhouette = VALID_SILHOUETTES.includes(garmentData.silhouette) ? garmentData.silhouette : undefined;
  const lengthStyle = VALID_LENGTHS.includes(garmentData.lengthStyle) ? garmentData.lengthStyle : undefined;
  const rawPrice = Number(garmentData.priceUsd);
  const priceUsd = Number.isFinite(rawPrice) ? Math.max(0, Math.min(50000, Math.round(rawPrice))) : 0;
  const rawScore = Number(garmentData.pressedScore);
  const pressedScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 98;
  const rawSource = String(garmentData.sourceUrl || '').trim();
  const sourceUrl = rawSource && SAFE_HTTPS_RE.test(rawSource) && rawSource.length <= 512 ? rawSource : '';

  const docObj = {
    id,
    ownerId: uid,
    creatorHandle: verifiedHandle,
    title: String(garmentData.title || 'Scanned Garment').trim().slice(0, 80) || 'Scanned Garment',
    brand: String(garmentData.brand || 'My Closet').trim().slice(0, 60),
    category,
    ...(silhouette ? { silhouette } : {}),
    ...(lengthStyle ? { lengthStyle } : {}),
    colorHex: /^#[0-9a-fA-F]{6}$/.test(garmentData.colorHex || '') ? garmentData.colorHex : '#4A4B4E',
    colorName: String(garmentData.colorName || 'Charcoal').trim().slice(0, 32),
    season: String(garmentData.season || 'All-Season').trim().slice(0, 32),
    priceUsd,
    storeName: String(garmentData.storeName || 'Personal Closet').trim().slice(0, 60),
    sourceUrl,
    size: String(garmentData.size || 'M').trim().slice(0, 24),
    fitNotes: String(garmentData.fitNotes || '').trim().slice(0, 320),
    cutoutUrl,
    originalUrl: '',
    pressedScore,
    fitAdjust: validateFitAdjust(garmentData.fitAdjust),
    isPublic: Boolean(garmentData.isPublic),
    isFeatured: false,
    isWishlist: Boolean(garmentData.isWishlist),
    createdAt: now,
    updatedAt: now,
  };

  if (mode === 'firebase' && db) {
    await db.collection('garments').doc(id).set(docObj);
  } else {
    localStore.garments.set(id, docObj);
    saveLocalStoreToDisk();
  }
  return docObj;
}

export async function updateUserGarmentDoc(uid, garmentId, patch) {
  if (!isValidDocId(garmentId)) throw new Error('Invalid garment ID.');
  const updates = { updatedAt: Date.now() };
  if (typeof patch.title === 'string' && patch.title.trim()) updates.title = patch.title.trim().slice(0, 80);
  if (typeof patch.brand === 'string') updates.brand = patch.brand.trim().slice(0, 60);
  if (VALID_CATEGORIES.includes(patch.category)) updates.category = patch.category;
  if (VALID_SILHOUETTES.includes(patch.silhouette)) updates.silhouette = patch.silhouette;
  if (VALID_LENGTHS.includes(patch.lengthStyle)) updates.lengthStyle = patch.lengthStyle;
  if (typeof patch.isPublic === 'boolean') updates.isPublic = patch.isPublic;
  if (patch.fitAdjust && typeof patch.fitAdjust === 'object') updates.fitAdjust = validateFitAdjust(patch.fitAdjust);

  if (mode === 'firebase' && db) {
    const ref = db.collection('garments').doc(garmentId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.ownerId !== uid) {
      throw new Error('Garment not found.');
    }
    await ref.update(updates);
    return { id: snap.id, ...snap.data(), ...updates };
  }

  const existing = localStore.garments.get(garmentId);
  if (!existing || existing.ownerId !== uid) throw new Error('Garment not found.');
  const merged = { ...existing, ...updates };
  localStore.garments.set(garmentId, merged);
  saveLocalStoreToDisk();
  return merged;
}

export async function deleteUserGarmentDoc(uid, garmentId) {
  if (!isValidDocId(garmentId)) throw new Error('Invalid garment ID.');
  if (mode === 'firebase' && db) {
    const ref = db.collection('garments').doc(garmentId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.ownerId !== uid) {
      throw new Error('Garment not found.');
    }
    await ref.delete();
    return { deleted: true };
  }
  const existing = localStore.garments.get(garmentId);
  if (!existing || existing.ownerId !== uid) throw new Error('Garment not found.');
  localStore.garments.delete(garmentId);
  saveLocalStoreToDisk();
  return { deleted: true };
}

export async function saveUserLookDoc(uid, payload) {
  const garmentIds = Array.isArray(payload.garmentIds)
    ? [...new Set(payload.garmentIds.map(String).filter(isValidDocId))].slice(0, 10)
    : [];
  const aiRenderUrl = payload.aiRenderUrl
    ? await compressDataUrlForFirestore(payload.aiRenderUrl, 280000, 900)
    : '';
  const modelPhotoUrl = payload.modelPhotoUrl && !String(payload.modelPhotoUrl).startsWith('data:')
    ? String(payload.modelPhotoUrl).slice(0, 512)
    : '';

  let verifiedHandle = '';
  if (mode === 'firebase' && db) {
    const pSnap = await db.collection('profiles').doc(uid).get();
    if (pSnap.exists) verifiedHandle = String(pSnap.data()?.handle || '');
  } else {
    verifiedHandle = localStore.profiles.get(uid)?.handle || '';
  }

  const id = `look_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const docObj = {
    id,
    ownerId: uid,
    creatorHandle: verifiedHandle,
    title: String(payload.title || 'Saved Studio Look').trim().slice(0, 80) || 'Saved Studio Look',
    occasion: String(payload.occasion || 'All').slice(0, 32),
    stylistNote: String(payload.stylistNote || '').slice(0, 320),
    garmentIds,
    ...(aiRenderUrl ? { aiRenderUrl } : {}),
    ...(modelPhotoUrl ? { modelPhotoUrl } : {}),
    isPublic: false,
    isFeatured: false,
    likesCount: 0,
    createdAt: Date.now(),
  };

  if (mode === 'firebase' && db) {
    await db.collection('looks').doc(id).set(docObj);
  } else {
    localStore.looks.set(id, docObj);
    saveLocalStoreToDisk();
  }
  return docObj;
}

export async function deleteUserLookDoc(uid, lookId) {
  if (!isValidDocId(lookId)) throw new Error('Invalid look ID.');
  if (mode === 'firebase' && db) {
    const ref = db.collection('looks').doc(lookId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.ownerId !== uid) throw new Error('Look not found.');
    await ref.delete();
    return { deleted: true };
  }
  const existing = localStore.looks.get(lookId);
  if (!existing || existing.ownerId !== uid) throw new Error('Look not found.');
  localStore.looks.delete(lookId);
  saveLocalStoreToDisk();
  return { deleted: true };
}

export async function saveUserPreferencesDoc(uid, fitOverrides) {
  const safe = fitOverrides && typeof fitOverrides === 'object' ? fitOverrides : {};
  const cleaned = {};
  for (const [k, v] of Object.entries(safe).slice(0, 200)) {
    if (!isValidDocId(k) || !v || typeof v !== 'object') continue;
    cleaned[k] = {
      ...validateFitAdjust(v),
      ...(VALID_SILHOUETTES.includes(v.silhouette) ? { silhouette: v.silhouette } : {}),
      ...(VALID_LENGTHS.includes(v.lengthStyle) ? { lengthStyle: v.lengthStyle } : {}),
    };
  }
  const docObj = { fitOverrides: cleaned, updatedAt: Date.now() };
  if (mode === 'firebase' && db) {
    await db.collection('userPreferences').doc(uid).set(docObj, { merge: true });
  } else {
    localStore.prefs.set(uid, docObj);
    saveLocalStoreToDisk();
  }
  return docObj;
}
