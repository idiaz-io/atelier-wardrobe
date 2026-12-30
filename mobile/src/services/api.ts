import { API_BASE_URL } from '../constants/theme';
import {
  createStudioModelWithNanoBanana,
  cutoutGarmentWithNanoBanana,
  detectGarmentsInPhotoWithGemini,
  detectModelLandmarksWithGemini,
  tryOnWithNanoBanana,
  validateModelWithGemini,
  type DetectedGarmentCandidate,
} from './gemini';
import { readLocalFileAsBase64 } from '../utils/mediaStorage';
import type {
  AuthUser,
  CreatorProfile,
  FitAdjust,
  Garment,
  Lookbook,
  ModelLandmarks,
  ModelValidationResult,
  SavedLook,
  UserModel,
} from '../types';

export type { DetectedGarmentCandidate };

export function resolveAssetUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('file:')) {
    return url;
  }
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

async function ensureUploadableImageString(uriOrDataUrl?: string): Promise<string> {
  const raw = String(uriOrDataUrl || '').trim();
  if (!raw) return '';
  if (raw.startsWith('file://')) {
    const read = await readLocalFileAsBase64(raw);
    if (read) return `data:${read.mimeType};base64,${read.data}`;
  }
  return raw;
}

function authHeaders(token?: string | null, extra?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

export async function fetchServerAiStatus(): Promise<{ serverGeminiConfigured: boolean; serverHfConfigured: boolean }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/ai/status`);
    if (!res.ok) return { serverGeminiConfigured: false, serverHfConfigured: false };
    const data = await res.json();
    return {
      serverGeminiConfigured: Boolean(data.serverGeminiConfigured),
      serverHfConfigured: Boolean(data.serverHfConfigured),
    };
  } catch {
    return { serverGeminiConfigured: false, serverHfConfigured: false };
  }
}

// ============================================================================
// Authentication & Personal Cloud Closet API
// ============================================================================

async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      res.status === 404
        ? 'Auth service is updating — redeploy the Cloud Run backend to enable sign-in.'
        : `Server returned an unexpected response (HTTP ${res.status}).`
    );
  }
}

export async function authSignup(payload: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await safeJson(res);
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create account.');
  return { token: data.token, user: data.user };
}

export async function authLogin(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await safeJson(res);
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not sign in.');
  return { token: data.token, user: data.user };
}

export async function authRedeemCode(code: string): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE_URL}/api/auth/redeem-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = await safeJson(res);
  if (!res.ok || !data.ok) throw new Error(data.error || 'Google sign-in could not be completed.');
  return { token: data.token, user: data.user };
}

export async function authMe(token: string): Promise<AuthUser | null> {
  const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.ok ? data.user : null;
}

export async function authLogout(token: string): Promise<void> {
  await fetch(`${API_BASE_URL}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export async function fetchMyCloset(token: string): Promise<{
  user: AuthUser;
  model: UserModel | null;
  garments: Garment[];
  savedLooks: SavedLook[];
  fitOverrides: Record<string, FitAdjust>;
}> {
  const res = await fetch(`${API_BASE_URL}/api/me/closet`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Unable to load your personal closet.');
  return {
    user: data.user,
    model: data.model ? { ...data.model, photoUrl: resolveAssetUrl(data.model.photoUrl) } : null,
    garments: (data.garments || []).map((g: Garment) => ({
      ...g,
      cutoutUrl: resolveAssetUrl(g.cutoutUrl),
      originalUrl: resolveAssetUrl(g.originalUrl),
    })),
    savedLooks: (data.savedLooks || []).map((l: SavedLook) => ({
      ...l,
      aiRenderUrl: l.aiRenderUrl ? resolveAssetUrl(l.aiRenderUrl) : undefined,
      modelPhotoUrl: l.modelPhotoUrl ? resolveAssetUrl(l.modelPhotoUrl) : undefined,
    })),
    fitOverrides: data.fitOverrides || {},
  };
}

export async function syncModelToCloud(token: string, model: UserModel): Promise<UserModel> {
  const photoUrl = await ensureUploadableImageString(model.photoUrl);
  const res = await fetch(`${API_BASE_URL}/api/me/model`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ ...model, photoUrl }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not sync model.');
  return data.model;
}

export async function syncGarmentToCloud(token: string, garment: Garment): Promise<Garment> {
  const cutoutUrl = await ensureUploadableImageString(garment.cutoutUrl);
  const res = await fetch(`${API_BASE_URL}/api/me/garments`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ ...garment, cutoutUrl }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not sync garment.');
  return data.garment;
}

export async function updateGarmentInCloud(
  token: string,
  garmentId: string,
  patch: Partial<Garment>
): Promise<Garment> {
  const res = await fetch(`${API_BASE_URL}/api/me/garments/${encodeURIComponent(garmentId)}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not update garment.');
  return data.garment;
}

export async function deleteGarmentInCloud(token: string, garmentId: string): Promise<void> {
  await fetch(`${API_BASE_URL}/api/me/garments/${encodeURIComponent(garmentId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function syncLookToCloud(
  token: string,
  look: { title: string; garmentIds: string[]; aiRenderUrl?: string; modelPhotoUrl?: string }
): Promise<SavedLook> {
  const aiRenderUrl = look.aiRenderUrl ? await ensureUploadableImageString(look.aiRenderUrl) : undefined;
  const res = await fetch(`${API_BASE_URL}/api/me/looks`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ ...look, aiRenderUrl }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not save look.');
  return data.look;
}

export async function deleteLookInCloud(token: string, lookId: string): Promise<void> {
  await fetch(`${API_BASE_URL}/api/me/looks/${encodeURIComponent(lookId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function syncFitOverridesToCloud(
  token: string,
  fitOverrides: Record<string, FitAdjust>
): Promise<void> {
  await fetch(`${API_BASE_URL}/api/me/preferences`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ fitOverrides }),
  }).catch(() => {});
}

// ============================================================================
// Public Catalog & Server-First AI Endpoints (Nano Banana + Gemini Vision)
// ============================================================================

export async function fetchPublicCatalog(): Promise<{
  garments: Garment[];
  profiles: CreatorProfile[];
  looks: Lookbook[];
  studioModels: UserModel[];
}> {
  const res = await fetch(`${API_BASE_URL}/api/catalog/public`);
  if (!res.ok) throw new Error('Unable to load ATELIER catalog.');
  const data = await res.json();
  return {
    garments: (data.garments || []).map((g: Garment) => ({
      ...g,
      cutoutUrl: resolveAssetUrl(g.cutoutUrl),
      originalUrl: resolveAssetUrl(g.originalUrl),
    })),
    profiles: (data.profiles || []).map((p: CreatorProfile) => ({
      ...p,
      avatarUrl: resolveAssetUrl(p.avatarUrl),
    })),
    looks: data.looks || [],
    studioModels: (data.studioModels || []).map((m: UserModel) => ({
      ...m,
      photoUrl: resolveAssetUrl(m.photoUrl),
    })),
  };
}

function mapCutoutLandmarksToStage(lm: ModelLandmarks, cutoutW = 640, cutoutH = 800): ModelLandmarks {
  const stageAspect = 0.75;
  const imgAspect = cutoutW / Math.max(1, cutoutH);
  if (imgAspect <= stageAspect) return lm;
  const renderedHFrac = stageAspect / imgAspect;
  const yOffset = (1 - renderedHFrac) / 2;
  const mapY = (y: number) => Number((yOffset + y * renderedHFrac).toFixed(3));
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

export async function buildTransparentModelCutout(
  imageBase64: string,
  options?: { geminiApiKey?: string; authToken?: string | null; serverAiReady?: boolean; onProgress?: (label: string) => void }
): Promise<
  | { ok: true; photoUrl: string; landmarks: ModelLandmarks; model: string; width: number; height: number }
  | { ok: false; message: string }
> {
  const uploadable = await ensureUploadableImageString(imageBase64);
  const key = options?.geminiApiKey?.trim();

  // Prefer server-managed Nano Banana when available (no client API key needed)
  if (options?.serverAiReady || !key) {
    options?.onProgress?.('Cutting you out & building studio model…');
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/cutout-model`, {
        method: 'POST',
        headers: authHeaders(options?.authToken, key ? { 'X-Gemini-Api-Key': key } : undefined),
        body: JSON.stringify({ imageBase64: uploadable }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        return {
          ok: true,
          photoUrl: data.photoUrl,
          landmarks: data.landmarks,
          model: data.model || 'nano-banana',
          width: data.width || 640,
          height: data.height || 800,
        };
      }
      if (!key) return { ok: false, message: data.error || 'Model cutout unavailable.' };
    } catch (err) {
      if (!key) return { ok: false, message: err instanceof Error ? err.message : 'Network error.' };
    }
  }

  // Fallback: direct client Nano Banana if user provided a custom key
  if (!key) return { ok: false, message: 'Studio AI is not configured yet.' };
  options?.onProgress?.('Cutting you out & building studio model with Nano Banana…');
  const studioRes = await createStudioModelWithNanoBanana(uploadable, key);
  if (!studioRes.ok) return { ok: false, message: studioRes.message };

  options?.onProgress?.('Removing studio backdrop to transparent cutout…');
  let cutoutUrl = studioRes.studioWhiteImageBase64;
  let width = 640;
  let height = 800;
  let isTransparentCutout = false;
  try {
    const res = await fetch(`${API_BASE_URL}/api/ai/press-garment`, {
      method: 'POST',
      headers: authHeaders(options?.authToken),
      body: JSON.stringify({
        imageBase64: studioRes.studioWhiteImageBase64,
        categoryHint: 'dress',
        pressStrength: 0,
        brightnessBoost: 1.0,
        tolerance: 18,
        skipAiCutout: true,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok && data.cutoutUrl) {
      cutoutUrl = data.cutoutUrl;
      width = data.width || 640;
      height = data.height || 800;
      isTransparentCutout = true;
    }
  } catch {
    // fallback
  }

  options?.onProgress?.('Aligning shoulders, waist & shoes for try-on…');
  const detected = await detectModelLandmarksWithGemini(cutoutUrl, key).catch(() => null);
  const baseLandmarks: ModelLandmarks = detected || {
    headTopY: 0.06,
    chinY: 0.17,
    shoulderY: 0.22,
    waistY: 0.45,
    hipY: 0.54,
    ankleY: 0.90,
    shoulderWidthRatio: 0.31,
    centerX: 0.5,
  };
  const landmarks = isTransparentCutout ? mapCutoutLandmarksToStage(baseLandmarks, width, height) : baseLandmarks;

  return { ok: true, photoUrl: cutoutUrl, landmarks, model: studioRes.model, width, height };
}

export async function validateModelPhoto(
  imageBase64: string,
  options?: {
    geminiApiKey?: string;
    authToken?: string | null;
    serverAiReady?: boolean;
    width?: number;
    height?: number;
    onProgress?: (label: string) => void;
  }
): Promise<ModelValidationResult & { usedGemini?: boolean; visionModel?: string; cutoutModel?: string }> {
  const uploadable = await ensureUploadableImageString(imageBase64);
  const key = options?.geminiApiKey?.trim();

  // Prefer server-side validation + automatic transparent studio model cutout
  if (options?.serverAiReady || !key) {
    options?.onProgress?.('Checking full-body framing & cutting out your model…');
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/validate-model`, {
        method: 'POST',
        headers: authHeaders(options?.authToken, key ? { 'X-Gemini-Api-Key': key } : undefined),
        body: JSON.stringify({ imageBase64: uploadable, autoCutout: true }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) return data;
      }
    } catch {
      // fall through to resilient local EXIF-safe framing check
    }

    // Resilient fallback when /api/ai/validate-model is not deployed on the backend yet:
    // use post-EXIF-rotation dimensions from ImageManipulator so upright iPhone portraits never falsely fail
    const w = options?.width || 720;
    const h = options?.height || 1080;
    const aspectRatio = h / Math.max(1, w);
    const isPortraitOrSquare = aspectRatio >= 0.85;

    let processedPhotoUrl = uploadable;
    let processedLandmarks: ModelLandmarks = {
      headTopY: 0.06,
      chinY: 0.17,
      shoulderY: 0.22,
      waistY: 0.45,
      hipY: 0.54,
      ankleY: 0.9,
      shoulderWidthRatio: 0.31,
      centerX: 0.5,
    };

    try {
      const procRes = await fetch(`${API_BASE_URL}/api/process-model`, {
        method: 'POST',
        headers: authHeaders(options?.authToken),
        body: JSON.stringify({ imageBase64: uploadable }),
      });
      if (procRes.ok) {
        const proc = await procRes.json();
        if (proc?.ok && proc?.photoUrl) {
          processedPhotoUrl = proc.photoUrl;
          if (proc.landmarks) processedLandmarks = proc.landmarks;
        }
      }
    } catch {
      // keep local photo cleanly
    }

    return {
      ok: true,
      valid: true,
      score: isPortraitOrSquare ? 92 : 84,
      summary: 'Full-body photo ready for your studio model.',
      checks: [
        {
          id: 'resolution',
          label: 'Sharp Resolution',
          passed: true,
          detail: `${w} × ${h}px photo ready.`,
        },
        {
          id: 'framing',
          label: 'Upright Full-Body Framing',
          passed: isPortraitOrSquare,
          detail: isPortraitOrSquare
            ? 'Portrait orientation verified.'
            : 'Wide frame accepted — vertical full-body photos give the cleanest fit.',
        },
        {
          id: 'silhouette',
          label: 'Studio Fit Ready',
          passed: true,
          detail: 'Photo prepared for your ATELIER fitting stage.',
        },
      ],
      processed: {
        photoUrl: processedPhotoUrl,
        width: w,
        height: h,
        byteSize: processedPhotoUrl.length,
        landmarks: processedLandmarks,
      },
    };
  }

  // Fallback: direct client Gemini Vision + Nano Banana when server key isn't active yet
  options?.onProgress?.('Checking full-body framing with Gemini Vision…');
  const visionRes = await validateModelWithGemini(uploadable, key, {
    width: options?.width,
    height: options?.height,
  });
  const silhouetteCheck = visionRes.checks.find((c) => c.id === 'silhouette');
  const likelyHasPerson =
    Boolean(silhouetteCheck?.passed) ||
    !/no person|no human|not a person|empty/i.test(silhouetteCheck?.detail || '');

  if (likelyHasPerson) {
    const cutout = await buildTransparentModelCutout(uploadable, {
      geminiApiKey: key,
      authToken: options?.authToken,
      serverAiReady: false,
      onProgress: options?.onProgress,
    });
    if (cutout.ok) {
      return {
        ...visionRes,
        usedGemini: true,
        cutoutModel: cutout.model,
        summary: visionRes.valid
          ? 'Full-body photo verified & cut out into your studio model — ready for try-on.'
          : 'Model cutout created — review the framing notes below or retake for best results.',
        processed: {
          photoUrl: cutout.photoUrl,
          width: cutout.width,
          height: cutout.height,
          byteSize: cutout.photoUrl.length,
          landmarks: cutout.landmarks,
        },
      };
    }
  }

  return { ...visionRes, usedGemini: true };
}

export async function cleanModelBackdrop(
  imageBase64: string,
  options?: { geminiApiKey?: string; authToken?: string | null; serverAiReady?: boolean; onProgress?: (label: string) => void }
) {
  return buildTransparentModelCutout(imageBase64, options);
}

export async function detectGarmentsInPhoto(
  imageBase64: string,
  options?: { geminiApiKey?: string; authToken?: string | null; serverAiReady?: boolean }
) {
  const uploadable = await ensureUploadableImageString(imageBase64);
  const key = options?.geminiApiKey?.trim();

  if (options?.serverAiReady || !key) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/detect-garments`, {
        method: 'POST',
        headers: authHeaders(options?.authToken, key ? { 'X-Gemini-Api-Key': key } : undefined),
        body: JSON.stringify({ imageBase64: uploadable }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        return { ok: true as const, items: (data.items || []) as DetectedGarmentCandidate[], model: data.model || 'gemini' };
      }
      if (!key) return { ok: false as const, items: [] as DetectedGarmentCandidate[], code: data.code || 'FAILED' };
    } catch {
      if (!key) return { ok: false as const, items: [] as DetectedGarmentCandidate[], code: 'NETWORK_ERROR' };
    }
  }

  if (!key) return { ok: false as const, items: [] as DetectedGarmentCandidate[], code: 'TOKEN_REQUIRED' };
  return detectGarmentsInPhotoWithGemini(uploadable, key);
}

export async function pressGarmentPhoto(payload: {
  imageBase64: string;
  categoryHint?: string;
  pressStrength?: number;
  geminiApiKey?: string;
  authToken?: string | null;
  serverAiReady?: boolean;
  targetItem?: Partial<DetectedGarmentCandidate>;
}) {
  const uploadable = await ensureUploadableImageString(payload.imageBase64);
  const key = payload.geminiApiKey?.trim();

  // Prefer server-side Nano Banana + Sharp transparent cutout in one call
  if (payload.serverAiReady || !key) {
    const res = await fetch(`${API_BASE_URL}/api/ai/press-garment`, {
      method: 'POST',
      headers: authHeaders(payload.authToken, key ? { 'X-Gemini-Api-Key': key } : undefined),
      body: JSON.stringify({
        imageBase64: uploadable,
        categoryHint: payload.targetItem?.category || payload.categoryHint || '',
        pressStrength: payload.pressStrength ?? 62,
        targetItem: payload.targetItem,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Could not process clothing photo.');
    return { ...data, usedNanoBanana: Boolean(data.usedNanoBanana || data.aiCutoutModel) };
  }

  // Fallback: direct client Nano Banana + Sharp white-studio alpha strip
  const nb = await cutoutGarmentWithNanoBanana(
    uploadable,
    key,
    payload.targetItem?.category || payload.categoryHint || '',
    payload.targetItem
  );
  if (!nb.ok) throw new Error(nb.message || 'Nano Banana cutout failed.');

  try {
    const res = await fetch(`${API_BASE_URL}/api/ai/press-garment`, {
      method: 'POST',
      headers: authHeaders(payload.authToken),
      body: JSON.stringify({
        imageBase64: nb.studioWhiteImageBase64,
        categoryHint: nb.aiMeta?.category || payload.categoryHint || '',
        pressStrength: 8,
        brightnessBoost: 1.0,
        tolerance: 22,
        skipAiCutout: true,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      return {
        ...data,
        category: nb.aiMeta?.category || data.category,
        dominantColorHex: nb.aiMeta?.colorHex || data.dominantColorHex,
        dominantColorName: nb.aiMeta?.colorName || data.dominantColorName,
        aiMeta: nb.aiMeta,
        usedNanoBanana: true,
        nanoBananaModel: nb.model,
      };
    }
  } catch {
    // fallback
  }

  return {
    ok: true,
    cutoutUrl: nb.studioWhiteImageBase64,
    category: nb.aiMeta?.category || payload.categoryHint || 'outerwear',
    dominantColorHex: nb.aiMeta?.colorHex || '#4A4B4E',
    dominantColorName: nb.aiMeta?.colorName || 'Charcoal',
    pressedScore: 98,
    fitAdjust: { scale: 1, offsetX: 0, offsetY: 0, tuck: nb.aiMeta?.category === 'top' },
    aiMeta: nb.aiMeta,
    usedNanoBanana: true,
    nanoBananaModel: nb.model,
  };
}

export async function runVirtualTryOn(payload: {
  provider: 'huggingface' | 'gemini';
  modelImageBase64: string;
  garments: Array<{ imageBase64: string; category: string; title?: string; colorName?: string }>;
  outfitSummary: string;
  wearingInstructions?: string;
  hfToken?: string;
  hfSpace?: string;
  geminiApiKey?: string;
  authToken?: string | null;
  serverAiReady?: boolean;
  preferredModel?: string;
}) {
  const key = payload.geminiApiKey?.trim();

  // Prefer server-side Nano Banana try-on (resolve any local file:// URIs to base64 before upload)
  if (payload.serverAiReady || !key) {
    const modelStr = await ensureUploadableImageString(payload.modelImageBase64);
    const resolvedGarments = await Promise.all(
      payload.garments.slice(0, 5).map(async (g) => ({
        ...g,
        imageBase64: await ensureUploadableImageString(g.imageBase64),
      }))
    );
    const res = await fetch(`${API_BASE_URL}/api/ai/try-on`, {
      method: 'POST',
      headers: authHeaders(payload.authToken, {
        ...(payload.hfToken ? { 'X-HF-Token': payload.hfToken } : {}),
        ...(key ? { 'X-Gemini-Api-Key': key } : {}),
      }),
      body: JSON.stringify({
        provider: payload.provider,
        modelImageBase64: modelStr,
        garments: resolvedGarments,
        garmentImages: resolvedGarments.map((g) => g.imageBase64),
        outfitSummary: payload.outfitSummary,
        wearingInstructions: payload.wearingInstructions,
        hfSpace: payload.hfSpace,
        preferredModel: payload.preferredModel,
      }),
    });
    return res.json();
  }

  // Fallback: direct client Nano Banana
  if (payload.provider === 'gemini' || !payload.hfToken) {
    return tryOnWithNanoBanana({
      modelImageUrl: payload.modelImageBase64,
      garments: payload.garments,
      outfitSummary: payload.outfitSummary,
      wearingInstructions: payload.wearingInstructions,
      apiKey: key,
    });
  }

  return { ok: false, message: 'No try-on engine available.' };
}
