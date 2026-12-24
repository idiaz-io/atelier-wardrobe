import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, getIdToken, handleFirestoreError, OperationType } from '../firebase';
import type {
  CreatorProfile,
  Garment,
  GarmentCategory,
  Lookbook,
  ModelLandmarks,
  ModelValidationResult,
  ReferralEvent,
  SimulatorItem,
  UserModel,
} from '../types';

export const DEFAULT_STUDIO_MODELS: UserModel[] = [
  {
    id: 'editorial_f',
    label: 'Studio Model I',
    subtitle: 'Full-body lookbook · Neutral base',
    photoUrl: '/assets/models/editorial_f.webp',
    heightCm: 174,
    bodyFit: 'Tailored',
    landmarks: {
      headTopY: 0.067,
      chinY: 0.175,
      shoulderY: 0.222,
      waistY: 0.425,
      hipY: 0.515,
      ankleY: 0.905,
      shoulderWidthRatio: 0.315,
      centerX: 0.5,
    },
  },
  {
    id: 'editorial_m',
    label: 'Studio Model II',
    subtitle: 'Full-body lookbook · Neutral base',
    photoUrl: '/assets/models/editorial_m.webp',
    heightCm: 183,
    bodyFit: 'Relaxed',
    landmarks: {
      headTopY: 0.063,
      chinY: 0.172,
      shoulderY: 0.228,
      waistY: 0.505,
      hipY: 0.57,
      ankleY: 0.908,
      shoulderWidthRatio: 0.375,
      centerX: 0.5,
    },
  },
];

export async function fetchPublicBootstrap(): Promise<{
  garments: Garment[];
  profiles: CreatorProfile[];
  looks: Lookbook[];
  studioModels: UserModel[];
  simulatorItems: SimulatorItem[];
}> {
  const res = await fetch('/api/catalog/public');
  if (!res.ok) throw new Error('Unable to load ATELIER catalog.');
  const data = await res.json();
  return {
    garments: data.garments || [],
    profiles: data.profiles || [],
    looks: data.looks || [],
    studioModels: data.studioModels?.length ? data.studioModels : DEFAULT_STUDIO_MODELS,
    simulatorItems: data.simulatorItems || [],
  };
}

export async function subscribePublicShowcase(handlers: {
  onGarments: (items: Garment[]) => void;
  onProfiles: (items: CreatorProfile[]) => void;
  onLooks: (items: Lookbook[]) => void;
}): Promise<Array<() => void>> {
  const unsubs: Array<() => void> = [];
  try {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'garments'), where('isPublic', '==', true), limit(80)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Garment, 'id'>) }))
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          if (items.length) handlers.onGarments(items);
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'profiles'), where('isPublicCloset', '==', true), limit(40)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CreatorProfile, 'id'>) }));
          if (items.length) handlers.onProfiles(items);
        },
        () => {}
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'looks'), where('isPublic', '==', true), limit(40)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Lookbook, 'id'>) }))
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          if (items.length) handlers.onLooks(items);
        },
        () => {}
      )
    );
  } catch {
    // Public bootstrap already loaded via REST API
  }
  return unsubs;
}

export function subscribeUserPrivateData(handlers: {
  onAuth: (user: User | null) => void;
  onMyGarments: (items: Garment[]) => void;
  onMyLooks: (items: Lookbook[]) => void;
  onMyModel: (model: UserModel | null) => void;
  onMyProfile: (profile: CreatorProfile | null) => void;
  onMyReferrals: (events: ReferralEvent[]) => void;
}): () => void {
  let innerUnsubs: Array<() => void> = [];

  const clearInner = () => {
    innerUnsubs.forEach((u) => {
      try {
        u();
      } catch {
        // ignore
      }
    });
    innerUnsubs = [];
  };

  const authUnsub = onAuthStateChanged(auth, (user) => {
    clearInner();
    handlers.onAuth(user);
    if (!user) {
      handlers.onMyGarments([]);
      handlers.onMyLooks([]);
      handlers.onMyModel(null);
      handlers.onMyProfile(null);
      handlers.onMyReferrals([]);
      return;
    }

    const uid = user.uid;
    innerUnsubs.push(
      onSnapshot(
        query(collection(db, 'garments'), where('ownerId', '==', uid), limit(120)),
        (snap) => {
          handlers.onMyGarments(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Garment, 'id'>) }))
              .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          );
        },
        () => {}
      )
    );
    innerUnsubs.push(
      onSnapshot(
        query(collection(db, 'looks'), where('ownerId', '==', uid), limit(60)),
        (snap) => {
          handlers.onMyLooks(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Lookbook, 'id'>) }))
              .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          );
        },
        () => {}
      )
    );
    innerUnsubs.push(
      onSnapshot(
        doc(db, 'userModels', uid),
        (snap) => {
          handlers.onMyModel(snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<UserModel, 'id'>) }) : null);
        },
        () => {}
      )
    );
    innerUnsubs.push(
      onSnapshot(
        doc(db, 'profiles', uid),
        (snap) => {
          handlers.onMyProfile(snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<CreatorProfile, 'id'>) }) : null);
        },
        () => {}
      )
    );
    innerUnsubs.push(
      onSnapshot(
        query(collection(db, 'referrals'), where('creatorId', '==', uid), limit(80)),
        (snap) => {
          handlers.onMyReferrals(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralEvent, 'id'>) }))
              .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
          );
        },
        () => {}
      )
    );
  });

  return () => {
    clearInner();
    authUnsub();
  };
}

export async function saveGarmentToCloset(
  payload: Omit<Garment, 'id' | 'ownerId' | 'isFeatured' | 'createdAt' | 'updatedAt'>
): Promise<Garment> {
  const u = auth.currentUser;
  if (!u) throw new Error('Sign in required.');
  const now = Date.now();
  const id = `g_${u.uid.slice(0, 6)}_${now}`;
  const docObj: Garment = {
    ...payload,
    id,
    ownerId: u.uid,
    isFeatured: false,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'garments', id), docObj);
    return docObj;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `garments/${id}`);
  }
}

export async function updateGarmentInCloset(id: string, patch: Partial<Garment>): Promise<void> {
  try {
    await updateDoc(doc(db, 'garments', id), { ...patch, updatedAt: Date.now() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `garments/${id}`);
  }
}

export async function deleteGarmentFromCloset(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'garments', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `garments/${id}`);
  }
}

export async function saveUserModel(
  modelData: Omit<UserModel, 'id' | 'ownerId' | 'updatedAt'>
): Promise<UserModel> {
  const u = auth.currentUser;
  if (!u) throw new Error('Sign in required.');
  const docObj: UserModel = {
    ...modelData,
    id: u.uid,
    ownerId: u.uid,
    updatedAt: Date.now(),
  };
  try {
    await setDoc(doc(db, 'userModels', u.uid), docObj, { merge: true });
    return docObj;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `userModels/${u.uid}`);
  }
}

export async function saveLookbook(
  payload: Omit<Lookbook, 'id' | 'ownerId' | 'isFeatured' | 'likesCount' | 'createdAt'>
): Promise<Lookbook> {
  const u = auth.currentUser;
  if (!u) throw new Error('Sign in required.');
  const now = Date.now();
  const id = `look_${u.uid.slice(0, 6)}_${now}`;
  const docObj: Lookbook = {
    ...payload,
    id,
    ownerId: u.uid,
    isFeatured: false,
    likesCount: 0,
    createdAt: now,
  };
  try {
    await setDoc(doc(db, 'looks', id), docObj);
    return docObj;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `looks/${id}`);
  }
}

export async function saveCreatorProfile(p: {
  handle: string;
  displayName: string;
  bio: string;
  styleTags: string[];
  isPublicCloset: boolean;
}): Promise<CreatorProfile> {
  const u = auth.currentUser;
  if (!u) throw new Error('Sign in required.');
  const now = Date.now();
  const docObj: CreatorProfile = {
    id: u.uid,
    handle: p.handle.trim().toLowerCase(),
    displayName: p.displayName.trim() || u.displayName || 'ATELIER Member',
    bio: p.bio.trim(),
    avatarUrl: u.photoURL || '/assets/avatars/elena.webp',
    styleTags: p.styleTags,
    isPublicCloset: p.isPublicCloset,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'profiles', u.uid), docObj, { merge: true });
    return docObj;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `profiles/${u.uid}`);
  }
}

export async function apiPressGarment(params: {
  imageBase64: string;
  alreadyCutout?: boolean;
  pressStrength?: number;
  brightnessBoost?: number;
  categoryHint?: string;
  geminiApiKey?: string;
}): Promise<{
  ok: boolean;
  cutoutUrl: string;
  pressedScore: number;
  dominantColorHex?: string;
  dominantColorName?: string;
  category?: GarmentCategory;
  fitAdjust?: { scale: number; offsetX: number; offsetY: number; tuck: boolean };
  aiMeta?: {
    title?: string;
    brand?: string;
    category?: GarmentCategory;
    season?: string;
    fitNotes?: string;
  };
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.geminiApiKey) headers['X-Gemini-Api-Key'] = params.geminiApiKey;
  const res = await fetch('/api/ai/press-garment', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not press garment.');
  return data;
}

export async function apiValidateModel(imageBase64: string): Promise<ModelValidationResult> {
  const res = await fetch('/api/ai/validate-model', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64 }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not validate model photo.');
  return data;
}

export async function apiProcessModel(imageBase64: string): Promise<{
  photoUrl: string;
  landmarks: ModelLandmarks;
}> {
  const res = await fetch('/api/ai/process-model', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64 }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not process model photo.');
  return data;
}

export async function apiVirtualTryOn(params: {
  provider?: string;
  modelImageBase64: string;
  garments?: Array<{
    title: string;
    brand?: string;
    category: GarmentCategory;
    colorName: string;
    imageBase64: string;
  }>;
  garmentImages?: string[];
  outfitSummary?: string;
  preferredModel?: string;
  hfSpace?: string;
  hfToken?: string;
  geminiApiKey?: string;
}): Promise<{
  ok: boolean;
  imageUrl?: string;
  model?: string;
  providerUsed?: string;
  note?: string;
  message?: string;
  code?: string;
  error?: string;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.geminiApiKey) headers['X-Gemini-Api-Key'] = params.geminiApiKey;
  if (params.hfToken) headers['X-HF-Token'] = params.hfToken;
  const res = await fetch('/api/ai/try-on', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return res.json();
}

export async function apiExtractProductUrl(url: string): Promise<{
  title: string;
  brand: string;
  storeName: string;
  priceUsd: number;
  category: GarmentCategory;
  dominantColorHex?: string;
  dominantColorName?: string;
  imageUrl: string;
  cutoutUrl: string;
  sourceUrl: string;
  description?: string;
}> {
  const res = await fetch('/api/extension/extract-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not extract product URL.');
  return data.product || data;
}

export async function apiGenerateExtensionToken(): Promise<string> {
  const idToken = await getIdToken();
  if (!idToken) throw new Error('Sign in with Google first to generate a closet sync key.');
  const res = await fetch('/api/extension/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = await res.json();
  if (!res.ok || !data.token) throw new Error(data.error || 'Could not generate sync token.');
  return data.token;
}

export function apiTrackReferral(garmentId: string, eventType: 'try_on' | 'shop_click'): void {
  fetch('/api/referrals/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ garmentId, eventType }),
  }).catch(() => {});
}
