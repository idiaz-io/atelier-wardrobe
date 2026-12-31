import { readLocalFileAsBase64 } from '../utils/mediaStorage';
import type {
  GarmentCategory,
  GarmentLength,
  GarmentSilhouette,
  ModelLandmarks,
  ModelValidationCheck,
  ModelValidationResult,
} from '../types';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const TEXT_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
];

const IMAGE_MODELS = [
  'gemini-nano-banana-3',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-image-preview',
  'gemini-3-pro-image',
  'gemini-3-pro-image-preview',
  'gemini-3.1-flash-lite-image',
  'gemini-2.5-flash-image',
];

let cachedTextModel: string | null = null;
let cachedImageModel: string | null = null;

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let result = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const a = bytes[i];
    const b = i + 1 < len ? bytes[i + 1] : 0;
    const c = i + 2 < len ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    result += BASE64_CHARS[(triplet >> 18) & 0x3f];
    result += BASE64_CHARS[(triplet >> 12) & 0x3f];
    result += i + 1 < len ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    result += i + 2 < len ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return result;
}

export async function ensureInlineImageData(
  source: string
): Promise<{ mimeType: string; data: string } | null> {
  const raw = String(source || '').trim();
  if (!raw) return null;
  const match = raw.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { mimeType: match[1] || 'image/jpeg', data: match[2].replace(/\s+/g, '') };
  }
  if (raw.startsWith('file://')) {
    return readLocalFileAsBase64(raw);
  }
  if (/^https?:\/\//i.test(raw)) {
    try {
      const res = await fetch(raw);
      if (!res.ok) return null;
      const mime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      const buf = await res.arrayBuffer();
      return { mimeType: mime, data: arrayBufferToBase64(buf) };
    } catch {
      return null;
    }
  }
  return { mimeType: 'image/jpeg', data: raw.replace(/\s+/g, '') };
}

function parseErrorMessage(errText: string): string {
  try {
    const parsed = JSON.parse(errText);
    return parsed?.error?.message || errText.slice(0, 220);
  } catch {
    return errText.slice(0, 220);
  }
}

function isInvalidKey(status: number, errText: string): boolean {
  return status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(errText);
}

function isFreeTierZeroLimit(status: number, errText: string): boolean {
  return status === 429 && /free_tier/i.test(errText) && /limit:\s*0\b/i.test(errText);
}

async function discoverModels(apiKey: string, kind: 'text' | 'image', exclude: Set<string>): Promise<string[]> {
  try {
    const res = await fetch(`${GEMINI_API_BASE}/models`, {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const models = Array.isArray(json?.models) ? json.models : [];
    const found: string[] = [];
    for (const m of models) {
      const name = String(m?.name || '').replace(/^models\//, '');
      const methods: string[] = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      if (!name || exclude.has(name) || !methods.includes('generateContent')) continue;
      if (/imagen-|embedding|tts|live|veo/i.test(name)) continue;
      if (kind === 'image' && /image|banana/i.test(name)) found.push(name);
      if (kind === 'text' && /flash/i.test(name) && !/image|banana|audio|tts/i.test(name)) found.push(name);
    }
    return found.slice(0, 3);
  } catch {
    return [];
  }
}

export async function verifyGeminiApiKey(apiKey: string): Promise<{
  ok: boolean;
  message: string;
  imageModel?: string;
}> {
  const key = apiKey.trim();
  if (!key) return { ok: false, message: 'Enter your Gemini API key (AIza…).' };
  try {
    const res = await fetch(`${GEMINI_API_BASE}/models?pageSize=100`, {
      headers: { 'x-goog-api-key': key },
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, message: parseErrorMessage(txt) || `Key check failed (HTTP ${res.status}).` };
    }
    const json = await res.json();
    const names: string[] = (Array.isArray(json?.models) ? json.models : []).map((m: { name?: string }) =>
      String(m?.name || '').replace(/^models\//, '')
    );
    const preferredImg = IMAGE_MODELS.find((m) => names.includes(m)) || names.find((n) => /banana|flash-image|pro-image/i.test(n));
    const preferredText = TEXT_MODELS.find((m) => names.includes(m)) || names.find((n) => /gemini-.*flash/i.test(n) && !/image/i.test(n));
    if (preferredImg) cachedImageModel = preferredImg;
    if (preferredText) cachedTextModel = preferredText;
    return {
      ok: true,
      imageModel: preferredImg,
      message: preferredImg ? `Connected · ${preferredImg}` : 'Gemini API key verified',
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Network error verifying key.' };
  }
}

async function callGeminiJson<T>(
  apiKey: string,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  temperature = 0.1
): Promise<{ ok: true; data: T; model: string } | { ok: false; code: string; message: string }> {
  const key = apiKey.trim();
  const candidates = cachedTextModel
    ? [cachedTextModel, ...TEXT_MODELS.filter((m) => m !== cachedTextModel)]
    : [...TEXT_MODELS];
  const tried = new Set<string>();
  let lastError = 'Gemini Vision request failed.';
  let all404 = true;

  const tryOne = async (model: string) => {
    tried.add(model);
    const res = await fetch(`${GEMINI_API_BASE}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      lastError = parseErrorMessage(txt);
      if (isInvalidKey(res.status, txt)) {
        return { fatal: true as const, code: 'INVALID_TOKEN', message: `Invalid Gemini API key: ${lastError}` };
      }
      if (res.status !== 404) all404 = false;
      return null;
    }
    all404 = false;
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    try {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleaned) as T;
      cachedTextModel = model;
      return { ok: true as const, data: parsed, model };
    } catch {
      return null;
    }
  };

  for (const model of candidates) {
    try {
      const out = await tryOne(model);
      if (out?.ok) return out;
      if (out?.fatal) return { ok: false, code: out.code, message: out.message };
    } catch (err) {
      all404 = false;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  if (all404) {
    const discovered = await discoverModels(key, 'text', tried);
    for (const model of discovered) {
      try {
        const out = await tryOne(model);
        if (out?.ok) return out;
        if (out?.fatal) return { ok: false, code: out.code, message: out.message };
      } catch {
        // continue
      }
    }
  }

  return { ok: false, code: 'VISION_FAILED', message: lastError };
}

async function callNanoBananaImage(
  apiKey: string,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  aspectRatio: '3:4' | '1:1' = '3:4'
): Promise<{ ok: true; imageBase64: string; model: string } | { ok: false; code: string; message: string }> {
  const key = apiKey.trim();
  const candidates = cachedImageModel
    ? [cachedImageModel, ...IMAGE_MODELS.filter((m) => m !== cachedImageModel)]
    : [...IMAGE_MODELS];
  const tried = new Set<string>();
  let lastError = 'Nano Banana image generation failed.';
  let freeTierBlocked = false;
  let all404 = true;

  const tryOne = async (model: string) => {
    tried.add(model);
    const send = (withImageConfig: boolean) =>
      fetch(`${GEMINI_API_BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ['IMAGE', 'TEXT'],
            ...(withImageConfig ? { imageConfig: { aspectRatio } } : {}),
          },
        }),
      });

    const useConfig = model !== 'gemini-2.5-flash-image';
    let res = await send(useConfig);
    if (res.status === 400 && useConfig) {
      res = await send(false);
    }
    if (!res.ok) {
      const txt = await res.text();
      lastError = parseErrorMessage(txt);
      if (isInvalidKey(res.status, txt)) {
        return { fatal: true as const, code: 'INVALID_TOKEN', message: `Invalid Gemini API key: ${lastError}` };
      }
      if (isFreeTierZeroLimit(res.status, txt)) {
        freeTierBlocked = true;
      }
      if (res.status !== 404) all404 = false;
      return null;
    }
    all404 = false;
    const json = await res.json();
    const candParts = json?.candidates?.[0]?.content?.parts || [];
    const imageParts = candParts.filter(
      (p: { thought?: boolean; inlineData?: { data?: string }; inline_data?: { data?: string } }) =>
        p?.thought !== true && Boolean((p?.inlineData || p?.inline_data)?.data)
    );
    const imgPart = imageParts[imageParts.length - 1];
    if (imgPart) {
      const inline = imgPart.inlineData || imgPart.inline_data;
      const mime = inline.mimeType || inline.mime_type || 'image/png';
      cachedImageModel = model;
      return { ok: true as const, imageBase64: `data:${mime};base64,${inline.data}`, model };
    }
    lastError = 'Model did not return an image. Try a clearer photo.';
    return null;
  };

  for (const model of candidates) {
    try {
      const out = await tryOne(model);
      if (out?.ok) return out;
      if (out?.fatal) return { ok: false, code: out.code, message: out.message };
      if (freeTierBlocked && tried.size >= 2) break;
    } catch (err) {
      all404 = false;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  if (all404) {
    const discovered = await discoverModels(key, 'image', tried);
    for (const model of discovered) {
      try {
        const out = await tryOne(model);
        if (out?.ok) return out;
        if (out?.fatal) return { ok: false, code: out.code, message: out.message };
      } catch {
        // continue
      }
    }
  }

  if (freeTierBlocked) {
    return {
      ok: false,
      code: 'BILLING_REQUIRED',
      message:
        'Nano Banana requires billing enabled on your Google AI Studio Gemini API key (Free Tier image quota is 0). Enable Pay-as-you-go in Google AI Studio.',
    };
  }
  return { ok: false, code: 'IMAGE_FAILED', message: lastError };
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

interface VisionModelCheckPayload {
  personDetected: boolean;
  fullBodyVisible: boolean;
  headVisible?: boolean;
  feetVisible?: boolean;
  standingUpright: boolean;
  wellCentered: boolean;
  lightingGood: boolean;
  sharpFocus: boolean;
  silhouetteDetail?: string;
  framingDetail?: string;
  lightingDetail?: string;
  landmarks?: Partial<ModelLandmarks>;
}

export async function validateModelWithGemini(
  imageBase64: string,
  apiKey: string,
  dims?: { width?: number; height?: number }
): Promise<ModelValidationResult & { visionModel?: string }> {
  const inline = await ensureInlineImageData(imageBase64);
  if (!inline) throw new Error('Could not read image data.');

  const prompt = `You are a strict virtual try-on photo quality inspector. Carefully inspect this photo and decide whether it is a valid FULL-BODY standing photo of a single person suitable for virtual clothing try-on.
Respond strictly with valid JSON (no markdown fences):
{
  "personDetected": true or false,
  "fullBodyVisible": true or false,
  "headVisible": true or false,
  "feetVisible": true or false,
  "standingUpright": true or false,
  "wellCentered": true or false,
  "lightingGood": true or false,
  "sharpFocus": true or false,
  "silhouetteDetail": "Honest, specific 1-sentence feedback about whether a single person is visible head-to-toe (explicitly state if feet/legs/head are cropped, if it is a selfie/waist-up photo, or if no person is visible).",
  "framingDetail": "Honest 1-sentence feedback on standing posture, orientation, and centering.",
  "lightingDetail": "Honest 1-sentence feedback on exposure, contrast, and focus sharpness.",
  "landmarks": {
    "headTopY": 0.06,
    "chinY": 0.17,
    "shoulderY": 0.22,
    "waistY": 0.44,
    "hipY": 0.54,
    "ankleY": 0.90,
    "shoulderWidthRatio": 0.30,
    "centerX": 0.50
  }
}
Rules:
- Set fullBodyVisible=false if the photo is a selfie, headshot, chest-up, waist-up, knees-up, or if feet/shoes or top of head are cut off.
- Set personDetected=false if no human is clearly in the photo.
- Set standingUpright=true for ANY normal standing photo (including relaxed casual posture, slight head tilt, weight shifted on one leg, hand in pocket, or mirror selfies); only set standingUpright=false if the person is sitting, lying down, or the image itself is rotated sideways/upside-down.
- Set wellCentered=true as long as the person is reasonably visible within the frame (do not fail for minor off-center margins).
- Estimate normalized [0..1] body landmarks from the actual person in the photo.`;

  const res = await callGeminiJson<VisionModelCheckPayload>(apiKey, [{ text: prompt }, { inlineData: inline }], 0.1);
  if (!res.ok) {
    throw new Error(res.message);
  }
  const v = res.data;
  const w = dims?.width || 0;
  const h = dims?.height || 0;
  const resOk = w === 0 || h === 0 ? Boolean(v.sharpFocus) : w >= 360 && h >= 480 && Boolean(v.sharpFocus);
  const framingOk = Boolean(v.personDetected && v.standingUpright && v.wellCentered);
  const lightingOk = Boolean(v.lightingGood && v.sharpFocus);
  const silhouetteOk = Boolean(v.personDetected && v.fullBodyVisible);

  const checks: ModelValidationCheck[] = [
    {
      id: 'silhouette',
      label: 'Full-body person (head to toe)',
      passed: silhouetteOk,
      detail:
        v.silhouetteDetail ||
        (silhouetteOk
          ? 'Single person clearly visible from head to shoes.'
          : 'Step back so your full body from head to shoes is in frame.'),
    },
    {
      id: 'framing',
      label: 'Standing pose & vertical framing',
      passed: framingOk,
      detail:
        v.framingDetail ||
        (framingOk
          ? 'Standing upright and centered in portrait framing.'
          : 'Stand straight facing the camera and center yourself vertically.'),
    },
    {
      id: 'lighting',
      label: 'Natural lighting & sharp focus',
      passed: lightingOk,
      detail:
        v.lightingDetail ||
        (lightingOk ? 'Clear focus and balanced lighting.' : 'Use brighter, even light and hold steady.'),
    },
    {
      id: 'resolution',
      label: 'Crisp image resolution',
      passed: resOk,
      detail:
        w && h
          ? resOk
            ? `${w}×${h}px · sharp detail`
            : `${w}×${h}px · low detail or slightly soft focus`
          : resOk
            ? 'Sharp detail verified'
            : 'Photo looks blurry — tap to refocus.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const valid = passedCount === checks.length;
  const score = Math.round((passedCount / checks.length) * 100);
  const lm = v.landmarks || {};
  const landmarks: ModelLandmarks = {
    headTopY: clamp(lm.headTopY, 0.02, 0.25, 0.06),
    chinY: clamp(lm.chinY, 0.08, 0.35, 0.17),
    shoulderY: clamp(lm.shoulderY, 0.12, 0.42, 0.22),
    waistY: clamp(lm.waistY, 0.30, 0.65, 0.44),
    hipY: clamp(lm.hipY, 0.38, 0.72, 0.54),
    ankleY: clamp(lm.ankleY, 0.70, 0.98, 0.90),
    shoulderWidthRatio: clamp(lm.shoulderWidthRatio, 0.18, 0.52, 0.30),
    centerX: clamp(lm.centerX, 0.30, 0.70, 0.50),
  };

  return {
    ok: true,
    valid,
    score,
    visionModel: res.model,
    summary: valid
      ? 'Full-body photo verified by Gemini Vision — ready for virtual try-on.'
      : `${checks.length - passedCount} issue${checks.length - passedCount === 1 ? '' : 's'} detected — review the checks below.`,
    checks,
    processed: {
      photoUrl: imageBase64,
      width: w || 720,
      height: h || 960,
      byteSize: imageBase64.length,
      landmarks,
    },
  };
}

export async function createStudioModelWithNanoBanana(
  imageBase64: string,
  apiKey: string
): Promise<{ ok: true; studioWhiteImageBase64: string; model: string } | { ok: false; message: string }> {
  const inline = await ensureInlineImageData(imageBase64);
  if (!inline) return { ok: false, message: 'Could not read model image.' };

  const prompt = `Transform the EXACT person from this photograph into a full-body, editorial 3D-lit fashion studio avatar cutout reference on a completely flat, solid, uniform pure white #FFFFFF background.
Strict rules:
- Keep the person's EXACT face, facial features, expression, hairstyle, skin tone, gender, height, and real body proportions 100% faithful and recognizable.
- Relight the person with high-end 3-point fashion photography studio lighting (soft directional front-left key light, gentle warm fill, subtle rim highlight along shoulders and hair) so they look three-dimensional, crisp, and naturally sculpted as if standing inside a real luxury lookbook studio.
- Position them standing straight and upright, facing directly forward toward the camera, arms relaxed naturally down at their sides (slight natural gap between arms and torso), legs straight, feet flat and slightly apart, centered horizontally in the 3:4 frame with the top of the head near 6% from the top and the bottom of their shoes near 95% from the top.
- Dress them in simple, sleek, fitted base-layer clothes: a fitted matte warm light-grey/stone-grey crew-neck t-shirt or tank (#CFCBC4 — NOT pure white) and slim matte dark charcoal trousers/leggings with clean neutral low-profile shoes, so jackets, tops, trousers, and footwear can be placed cleanly over them in a virtual fitting room.
- Background MUST be 100% flat, uniform pure white #FFFFFF everywhere around the person (we composite our own 3D studio cyclorama wall and grounded floor shadow behind the transparent cutout) — completely remove the room, wall, mirror, furniture, floor line, gradients, and ALL cast shadows or drop shadows. No text, no borders, no props.`;

  const out = await callNanoBananaImage(apiKey, [{ text: prompt }, { inlineData: inline }], '3:4');
  if (!out.ok) return { ok: false, message: out.message };
  return { ok: true, studioWhiteImageBase64: out.imageBase64, model: out.model };
}

export async function detectModelLandmarksWithGemini(
  imageBase64: string,
  apiKey: string
): Promise<ModelLandmarks | null> {
  const inline = await ensureInlineImageData(imageBase64);
  if (!inline) return null;

  const prompt = `Locate the exact normalized [0..1] anatomical landmark coordinates of the standing person in this studio cutout image (0=top/left edge, 1=bottom/right edge).
Respond strictly with valid JSON (no markdown fences):
{
  "headTopY": 0.06,
  "chinY": 0.17,
  "shoulderY": 0.22,
  "waistY": 0.44,
  "hipY": 0.54,
  "ankleY": 0.90,
  "shoulderWidthRatio": 0.30,
  "centerX": 0.50
}`;

  const res = await callGeminiJson<Partial<ModelLandmarks>>(apiKey, [{ text: prompt }, { inlineData: inline }], 0.05);
  if (!res.ok || !res.data) return null;
  const lm = res.data;
  return {
    headTopY: clamp(lm.headTopY, 0.02, 0.22, 0.06),
    chinY: clamp(lm.chinY, 0.09, 0.30, 0.17),
    shoulderY: clamp(lm.shoulderY, 0.14, 0.36, 0.22),
    waistY: clamp(lm.waistY, 0.32, 0.58, 0.44),
    hipY: clamp(lm.hipY, 0.40, 0.66, 0.54),
    ankleY: clamp(lm.ankleY, 0.76, 0.96, 0.90),
    shoulderWidthRatio: clamp(lm.shoulderWidthRatio, 0.20, 0.46, 0.31),
    centerX: clamp(lm.centerX, 0.38, 0.62, 0.50),
  };
}

export interface GarmentAiMeta {
  title: string;
  brand: string;
  category: GarmentCategory;
  colorName: string;
  colorHex: string;
  season: string;
  fitNotes: string;
  silhouette?: GarmentSilhouette;
  lengthStyle?: GarmentLength;
}

export interface DetectedGarmentCandidate extends GarmentAiMeta {
  id: string;
  visualCue: string;
}

const VALID_CATEGORIES: GarmentCategory[] = [
  'outerwear',
  'top',
  'bottom',
  'dress',
  'footwear',
  'headwear',
  'accessory',
];

const VALID_SILHOUETTES: GarmentSilhouette[] = [
  'fitted',
  'tailored',
  'relaxed',
  'oversized',
  'baggy',
  'wide-leg',
  'cropped',
];

const VALID_LENGTHS: GarmentLength[] = ['cropped', 'regular', 'long', 'full-puddle'];

function parseSilhouette(val: unknown): GarmentSilhouette | undefined {
  const s = String(val || '').toLowerCase().trim() as GarmentSilhouette;
  return VALID_SILHOUETTES.includes(s) ? s : undefined;
}

function parseLengthStyle(val: unknown): GarmentLength | undefined {
  const l = String(val || '').toLowerCase().trim() as GarmentLength;
  return VALID_LENGTHS.includes(l) ? l : undefined;
}

export async function detectGarmentsInPhotoWithGemini(
  imageBase64: string,
  apiKey: string
): Promise<{ ok: true; items: DetectedGarmentCandidate[]; model: string } | { ok: false; code: string; message: string }> {
  const inline = await ensureInlineImageData(imageBase64);
  if (!inline) return { ok: false, code: 'INVALID_IMAGE', message: 'Could not read photo.' };

  const prompt = `Inspect this photograph and list EVERY distinct wearable clothing item, pair of shoes, hat, bag, or fashion accessory clearly visible (whether worn in an outfit, laid flat together, or hanging side by side).
Respond strictly with valid JSON (no markdown fences):
{
  "items": [
    {
      "title": "Concise 2-5 word catalog title (e.g. Baggy Indigo Cargo Jeans, Oversized Olive Chore Jacket, Black Leather Loafers)",
      "brand": "Visible brand name or 'My Closet'",
      "category": "one of: outerwear, top, bottom, dress, footwear, headwear, accessory",
      "silhouette": "one of: fitted, tailored, relaxed, oversized, baggy, wide-leg, cropped",
      "lengthStyle": "one of: cropped, regular, long, full-puddle",
      "colorName": "Refined fashion color name (e.g. Camel, Obsidian, Ivory, Slate Navy, Olive)",
      "colorHex": "#RRGGBB hex approximating the primary fabric color",
      "season": "one of: All-Season, Spring/Summer, Autumn/Winter",
      "fitNotes": "One concise sentence describing exact silhouette, volume (e.g. baggy wide leg, boxy oversized shoulder, slim fitted), and fabric drape.",
      "visualCue": "Short visual phrase pinpointing THIS exact item in the photo (e.g. 'the belted camel trench coat worn on top' or 'the baggy wide-leg cargo pants')."
    }
  ]
}
Rules:
- Pay close attention to real garment proportions: classify wide/loose/puddle pants as "baggy" or "wide-leg" (NOT "tailored"), and boxy/loose jackets or hoodies as "oversized" or "relaxed".
- Treat a matching pair of shoes as ONE footwear item.
- Do NOT invent items that are not clearly visible.
- Return at most 6 distinct items, ordered from most prominent to least prominent.
- If no wearable clothing/footwear/accessories are visible, return {"items": []}.`;

  const res = await callGeminiJson<{ items?: Array<Partial<DetectedGarmentCandidate>> }>(
    apiKey,
    [{ text: prompt }, { inlineData: inline }],
    0.15
  );
  if (!res.ok) {
    return { ok: false, code: res.code, message: res.message };
  }

  const rawItems = Array.isArray(res.data?.items) ? res.data.items : [];
  const items: DetectedGarmentCandidate[] = rawItems.slice(0, 6).map((item, idx) => {
    const rawCat = String(item?.category || '').toLowerCase().trim() as GarmentCategory;
    const category: GarmentCategory = VALID_CATEGORIES.includes(rawCat) ? rawCat : 'outerwear';
    const title = String(item?.title || `Garment ${idx + 1}`).slice(0, 60);
    return {
      id: `det_${Date.now()}_${idx}`,
      title,
      brand: String(item?.brand || 'My Closet').slice(0, 40),
      category,
      silhouette: parseSilhouette(item?.silhouette),
      lengthStyle: parseLengthStyle(item?.lengthStyle),
      colorName: String(item?.colorName || 'Charcoal').slice(0, 32),
      colorHex: /^#[0-9a-fA-F]{6}$/.test(String(item?.colorHex || '')) ? String(item?.colorHex) : '#4A4B4E',
      season: String(item?.season || 'All-Season'),
      fitNotes: String(item?.fitNotes || 'Cut out and pressed with Nano Banana.'),
      visualCue: String(item?.visualCue || title).slice(0, 140),
    };
  });

  return { ok: true, items, model: res.model };
}

export async function cutoutGarmentWithNanoBanana(
  imageBase64: string,
  apiKey: string,
  categoryHint = '',
  targetItem?: Partial<DetectedGarmentCandidate>
): Promise<
  | { ok: true; studioWhiteImageBase64: string; model: string; aiMeta: GarmentAiMeta | null }
  | { ok: false; code: string; message: string }
> {
  const inline = await ensureInlineImageData(imageBase64);
  if (!inline) return { ok: false, code: 'INVALID_IMAGE', message: 'Could not read garment photo.' };

  const targetTitle = targetItem?.title ? `${targetItem.colorName ? `${targetItem.colorName} ` : ''}${targetItem.title}` : '';
  const targetCue = targetItem?.visualCue ? ` (${targetItem.visualCue})` : '';
  const silhouetteCue = targetItem?.silhouette ? `, ${targetItem.silhouette} silhouette` : '';
  const hintText = targetItem?.category || categoryHint ? ` [category: ${targetItem?.category || categoryHint}${silhouetteCue}]` : '';

  const colorHintStr = `${targetItem?.colorName || ''} ${targetItem?.title || ''} ${targetItem?.visualCue || ''}`;
  const useChromaGreen = /\b(pink|magenta|fuchsia|purple|lavender|plum|violet|rose|berry|burgundy|wine|red)\b/i.test(colorHintStr);
  const chromaHex = useChromaGreen ? '#00FF00' : '#FF00FF';
  const chromaName = useChromaGreen ? 'pure vivid chroma-key green (#00FF00)' : 'pure vivid chroma-key magenta (#FF00FF)';

  const cutoutPrompt = targetTitle
    ? `This photograph may contain multiple garments or a full outfit. Extract ONLY this single target item: "${targetTitle}"${targetCue}${hintText}.
Render ONLY that single target item as a crisp luxury e-commerce flat-lay / ghost-mannequin studio product photograph centered with generous margin on a completely flat, solid, unlit ${chromaName} background.
Strict rules:
- Completely EXCLUDE and REMOVE every other clothing item, layer, shoe, accessory, person, skin, hands, body parts, hangers, bed, floor, walls, tags, clutter, and ALL cast shadows or drop shadows.
- STRICTLY preserve EVERY stripe, check, plaid, print, white/ivory/cream band, collar, cuff, button, zipper, and stitching with crisp exact edges — keep white and light fabrics neutral and NEVER let the ${chromaHex} background tint or spill onto the garment.
- STRICTLY preserve the garment's true cut, volume, and proportions — if trousers are baggy, wide-leg, or flared, keep the full wide leg width and loose silhouette (do NOT slim or taper them); if a jacket/top is oversized, boxy, or cropped, preserve that exact boxy or cropped shape.
- Reconstruct any portion of the target item naturally if slightly overlapped by another layer, while faithfully preserving its exact original colors and fabric texture.
- Smooth out heavy unintentional creases while keeping the natural garment structure, and keep the ENTIRE target item inside the frame with nothing cropped.
- Background MUST be 100% uniform flat solid ${chromaHex} everywhere around the item (no gradients, no vignettes, no shadows, no text, no watermarks, no mannequin parts).`
    : `Extract ONLY the single primary clothing item, pair of shoes, or fashion accessory${hintText} from this photograph and render it as a crisp luxury e-commerce flat-lay / ghost-mannequin studio product photograph centered with generous margin on a completely flat, solid, unlit ${chromaName} background.
Strict rules:
- Completely remove the original background, bed, sheets, floor, carpet, table, walls, hands, body parts, hangers, tags, clutter, and ALL drop shadows or cast shadows.
- STRICTLY preserve EVERY stripe, check, plaid, print, white/ivory/cream band, collar, cuff, button, zipper, and stitching with crisp exact edges — keep white and light fabrics neutral and NEVER let the ${chromaHex} background tint or spill onto the garment.
- STRICTLY preserve the garment's true cut, volume, and silhouette — keep baggy/wide-leg trousers wide and loose (do NOT taper or slim them), and keep oversized/boxy or cropped tops/jackets true to their real shape.
- Smooth out heavy wrinkles naturally while faithfully preserving the exact original colors and fabric texture.
- Show the ENTIRE garment completely inside the frame with nothing cropped at any edge.
- Background MUST be 100% uniform flat solid ${chromaHex} everywhere around the garment (no gradients, no vignettes, no shadows, no text, no watermarks, no mannequin parts).`;

  const metaPrompt = `Identify the single primary clothing item, footwear, or accessory in this photograph for a digital wardrobe catalog. Respond strictly with valid JSON (no markdown fences):
{
  "title": "Concise 2-5 word catalog title (e.g. Baggy Cargo Trousers, Oversized Wool Blazer, White Cotton Tee)",
  "brand": "Visible brand or 'My Closet'",
  "category": "one of: outerwear, top, bottom, dress, footwear, headwear, accessory",
  "silhouette": "one of: fitted, tailored, relaxed, oversized, baggy, wide-leg, cropped",
  "lengthStyle": "one of: cropped, regular, long, full-puddle",
  "colorName": "Refined fashion color name (e.g. Obsidian, Ivory, Camel, Slate Navy, Olive)",
  "colorHex": "#RRGGBB hex approximating the primary fabric color",
  "season": "one of: All-Season, Spring/Summer, Autumn/Winter",
  "fitNotes": "One concise sentence describing exact silhouette, volume, and fabric."
}`;

  const [imgRes, metaRes] = await Promise.all([
    callNanoBananaImage(apiKey, [{ text: cutoutPrompt }, { inlineData: inline }], '3:4'),
    targetItem?.title
      ? Promise.resolve(null)
      : callGeminiJson<Partial<GarmentAiMeta>>(apiKey, [{ text: metaPrompt }, { inlineData: inline }], 0.15).catch(() => null),
  ]);

  if (!imgRes.ok) {
    return { ok: false, code: imgRes.code, message: imgRes.message };
  }

  let aiMeta: GarmentAiMeta | null = null;
  if (targetItem?.title) {
    aiMeta = {
      title: targetItem.title,
      brand: targetItem.brand || 'My Closet',
      category: targetItem.category || 'outerwear',
      silhouette: targetItem.silhouette,
      lengthStyle: targetItem.lengthStyle,
      colorName: targetItem.colorName || 'Charcoal',
      colorHex: targetItem.colorHex || '#4A4B4E',
      season: targetItem.season || 'All-Season',
      fitNotes: targetItem.fitNotes || 'Cut out and pressed with Nano Banana.',
    };
  } else if (metaRes && metaRes.ok && metaRes.data) {
    const rawCat = String(metaRes.data.category || '').toLowerCase().trim() as GarmentCategory;
    aiMeta = {
      title: String(metaRes.data.title || 'Scanned Garment').slice(0, 60),
      brand: String(metaRes.data.brand || 'My Closet').slice(0, 40),
      category: VALID_CATEGORIES.includes(rawCat) ? rawCat : 'outerwear',
      silhouette: parseSilhouette(metaRes.data.silhouette),
      lengthStyle: parseLengthStyle(metaRes.data.lengthStyle),
      colorName: String(metaRes.data.colorName || 'Charcoal').slice(0, 32),
      colorHex: /^#[0-9a-fA-F]{6}$/.test(String(metaRes.data.colorHex || '')) ? String(metaRes.data.colorHex) : '#4A4B4E',
      season: String(metaRes.data.season || 'All-Season'),
      fitNotes: String(metaRes.data.fitNotes || 'Cut out and pressed with Nano Banana.'),
    };
  }

  return {
    ok: true,
    studioWhiteImageBase64: imgRes.imageBase64,
    model: imgRes.model,
    aiMeta,
  };
}

export async function tryOnWithNanoBanana(payload: {
  modelImageUrl: string;
  garments: Array<{ imageBase64: string; category: string; title?: string; colorName?: string }>;
  outfitSummary: string;
  wearingInstructions?: string;
  apiKey: string;
}): Promise<{ ok: boolean; imageUrl?: string; model?: string; message?: string; code?: string }> {
  const modelInline = await ensureInlineImageData(payload.modelImageUrl);
  if (!modelInline) {
    return { ok: false, code: 'INVALID_IMAGE', message: 'Could not load your model photo for try-on.' };
  }

  const garmentInlines = (
    await Promise.all(payload.garments.slice(0, 5).map((g) => ensureInlineImageData(g.imageBase64)))
  ).filter((x): x is { mimeType: string; data: string } => Boolean(x));

  if (!garmentInlines.length) {
    return { ok: false, code: 'INVALID_IMAGE', message: 'Could not load selected garment cutouts for try-on.' };
  }

  const stylingBlock = payload.wearingInstructions
    ? `\n\nExact garment silhouette & wearing rules (MUST FOLLOW STRICTLY):\n${payload.wearingInstructions}`
    : '';

  const prompt = `Create a photorealistic luxury fashion editorial full-body studio photograph showing the exact person from the first image wearing the exact clothing items from the following reference images (${payload.outfitSummary}).
Strict fidelity rules:
- Keep the person's exact face, facial features, hair, skin tone, body proportions, and natural standing pose completely faithful to the first photo.
- STRICTLY preserve each garment's REAL silhouette, volume, cut, and drape from the reference images — baggy, wide-leg, cargo, or oversized garments MUST remain genuinely loose, roomy, and baggy on the body (NEVER slim, taper, tighten, or force baggy/oversized pieces into a skinny or tailored fit!).
- Follow realistic outfit layering: wide/baggy trouser hems drape and stack naturally over the tops of shoes; tucked tops sit neatly inside the waistband; untucked boxy tops drape over the waistband; outerwear layers naturally over inner tops.
- Preserve exact fabrics, colors, patterns, buttons, collars, pockets, and stitching with realistic gravity folds and creases.${stylingBlock}
- Place the person standing naturally inside a refined 3D architectural infinity-cove photo studio (warm alabaster plaster backdrop #F3F0EA curving seamlessly into a subtle studio floor with soft directional fashion daylight and realistic natural contact shadows beneath their shoes). No text, no watermarks, no borders, no extra objects.`;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: prompt },
    { inlineData: modelInline },
    ...garmentInlines.map((inlineData) => ({ inlineData })),
  ];

  const res = await callNanoBananaImage(payload.apiKey, parts, '3:4');
  if (!res.ok) {
    return { ok: false, code: res.code, message: res.message };
  }
  return { ok: true, imageUrl: res.imageBase64, model: res.model };
}
