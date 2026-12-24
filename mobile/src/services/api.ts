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
import type {
  CreatorProfile,
  Garment,
  Lookbook,
  ModelLandmarks,
  ModelValidationResult,
  UserModel,
} from '../types';

export function resolveAssetUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('file:')) {
    return url;
  }
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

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
  // ModelStage canvas is 3:4 (0.75). Cutout canvas is 640x800 (0.80) rendered with resizeMode="contain".
  const stageAspect = 0.75;
  const imgAspect = cutoutW / Math.max(1, cutoutH);
  if (imgAspect <= stageAspect) return lm;
  const renderedHFrac = stageAspect / imgAspect; // 0.9375 for 640x800
  const yOffset = (1 - renderedHFrac) / 2; // 0.03125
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
  geminiApiKey: string,
  onProgress?: (label: string) => void
): Promise<
  | { ok: true; photoUrl: string; landmarks: ModelLandmarks; model: string; width: number; height: number }
  | { ok: false; message: string }
> {
  onProgress?.('Cutting you out & building studio model with Nano Banana…');
  const studioRes = await createStudioModelWithNanoBanana(imageBase64, geminiApiKey);
  if (!studioRes.ok) {
    return { ok: false, message: studioRes.message };
  }

  onProgress?.('Removing studio backdrop to transparent cutout…');
  let cutoutUrl = studioRes.studioWhiteImageBase64;
  let width = 640;
  let height = 800;
  let isTransparentCutout = false;

  try {
    const res = await fetch(`${API_BASE_URL}/api/ai/press-garment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    // fallback to studio white image if backend is temporarily unreachable
  }

  onProgress?.('Aligning shoulders, waist & shoes for try-on…');
  const detected = await detectModelLandmarksWithGemini(cutoutUrl, geminiApiKey).catch(() => null);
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

  return {
    ok: true,
    photoUrl: cutoutUrl,
    landmarks,
    model: studioRes.model,
    width,
    height,
  };
}

export async function validateModelPhoto(
  imageBase64: string,
  options?: { geminiApiKey?: string; width?: number; height?: number; onProgress?: (label: string) => void }
): Promise<ModelValidationResult & { usedGemini?: boolean; visionModel?: string; cutoutModel?: string }> {
  const key = options?.geminiApiKey?.trim();
  if (key) {
    options?.onProgress?.('Checking full-body framing with Gemini Vision…');
    const visionRes = await validateModelWithGemini(imageBase64, key, {
      width: options?.width,
      height: options?.height,
    });

    // Automatically convert into a clean transparent studio model cutout whenever a person is detected
    const silhouetteCheck = visionRes.checks.find((c) => c.id === 'silhouette');
    const likelyHasPerson =
      Boolean(silhouetteCheck?.passed) ||
      !/no person|no human|not a person|empty/i.test(silhouetteCheck?.detail || '');

    if (likelyHasPerson) {
      const cutout = await buildTransparentModelCutout(imageBase64, key, options?.onProgress);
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

    // Fallback if Nano Banana cutout failed or no person was detected
    const cropRes = await fetch(`${API_BASE_URL}/api/ai/process-model`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64 }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    return {
      ...visionRes,
      usedGemini: true,
      processed: visionRes.processed
        ? {
            ...visionRes.processed,
            photoUrl: cropRes?.photoUrl || visionRes.processed.photoUrl,
            width: cropRes?.width || visionRes.processed.width,
            height: cropRes?.height || visionRes.processed.height,
          }
        : null,
    };
  }

  const res = await fetch(`${API_BASE_URL}/api/ai/validate-model`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64 }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not validate photo.');
  return { ...data, usedGemini: false };
}

export async function cleanModelBackdrop(
  imageBase64: string,
  geminiApiKey: string,
  onProgress?: (label: string) => void
) {
  return buildTransparentModelCutout(imageBase64, geminiApiKey, onProgress);
}

export type { DetectedGarmentCandidate };

export async function detectGarmentsInPhoto(imageBase64: string, geminiApiKey?: string) {
  const key = geminiApiKey?.trim();
  if (!key) return { ok: false as const, items: [] as DetectedGarmentCandidate[], code: 'TOKEN_REQUIRED' };
  return detectGarmentsInPhotoWithGemini(imageBase64, key);
}

export async function pressGarmentPhoto(payload: {
  imageBase64: string;
  categoryHint?: string;
  pressStrength?: number;
  geminiApiKey?: string;
  targetItem?: Partial<DetectedGarmentCandidate>;
}) {
  const key = payload.geminiApiKey?.trim();

  if (key) {
    // Stage 1: Nano Banana extracts & presses ONLY the target garment onto a clean pure #FFFFFF studio canvas
    const nb = await cutoutGarmentWithNanoBanana(
      payload.imageBase64,
      key,
      payload.targetItem?.category || payload.categoryHint || '',
      payload.targetItem
    );
    if (!nb.ok) {
      throw new Error(nb.message || 'Nano Banana cutout failed.');
    }

    // Stage 2: Crisp white-studio alpha removal & centering via backend Sharp processor
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai/press-garment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      // Fallback gracefully to the Nano Banana studio product image if backend is unreachable
    }

    return {
      ok: true,
      cutoutUrl: nb.studioWhiteImageBase64,
      category: nb.aiMeta?.category || payload.categoryHint || 'outerwear',
      dominantColorHex: nb.aiMeta?.colorHex || '#4A4B4E',
      dominantColorName: nb.aiMeta?.colorName || 'Charcoal',
      pressedScore: 98,
      fitAdjust: {
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        tuck: nb.aiMeta?.category === 'top',
      },
      aiMeta: nb.aiMeta,
      usedNanoBanana: true,
      nanoBananaModel: nb.model,
    };
  }

  // Fallback without Gemini key: backend Sharp flood-fill
  const { geminiApiKey: _unused, ...body } = payload;
  const res = await fetch(`${API_BASE_URL}/api/ai/press-garment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not process clothing photo.');
  return { ...data, usedNanoBanana: false };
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
  preferredModel?: string;
}) {
  const key = payload.geminiApiKey?.trim();
  if (key && (payload.provider === 'gemini' || !payload.hfToken)) {
    return tryOnWithNanoBanana({
      modelImageUrl: payload.modelImageBase64,
      garments: payload.garments,
      outfitSummary: payload.outfitSummary,
      wearingInstructions: payload.wearingInstructions,
      apiKey: key,
    });
  }

  const { hfToken, geminiApiKey, ...body } = payload;
  const res = await fetch(`${API_BASE_URL}/api/ai/try-on`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(hfToken ? { 'X-HF-Token': hfToken } : {}),
      ...(geminiApiKey ? { 'X-Gemini-Api-Key': geminiApiKey } : {}),
    },
    body: JSON.stringify({
      ...body,
      garmentImages: payload.garments.map((g) => g.imageBase64),
    }),
  });
  return res.json();
}
