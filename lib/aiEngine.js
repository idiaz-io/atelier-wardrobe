import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const PUBLIC_DIR = path.join(process.cwd(), 'public');

const COLOR_GROUPS = {
  neutralLight: ['alabaster', 'ivory', 'oatmeal', 'stone grey'],
  neutralWarm: ['camel', 'cognac', 'espresso', 'ivory', 'oatmeal'],
  neutralDark: ['obsidian', 'charcoal', 'slate navy', 'espresso'],
  accentCool: ['indigo', 'sky blue', 'slate navy', 'sage'],
  accentEarth: ['olive', 'camel', 'cognac', 'burgundy', 'sage'],
};

function colorGroupOf(colorName = '') {
  const lower = colorName.toLowerCase();
  const groups = [];
  for (const [k, vals] of Object.entries(COLOR_GROUPS)) {
    if (vals.some((v) => lower.includes(v))) groups.push(k);
  }
  return groups.length ? groups : ['neutralLight'];
}

function scorePair(a, b) {
  if (!a || !b) return 0;
  const ga = colorGroupOf(a.colorName);
  const gb = colorGroupOf(b.colorName);
  if (ga.some((g) => gb.includes(g))) return 3;
  if ((ga.includes('neutralLight') && gb.includes('neutralDark')) || (ga.includes('neutralDark') && gb.includes('neutralLight'))) return 4;
  if ((ga.includes('neutralWarm') && gb.includes('accentCool')) || (ga.includes('accentCool') && gb.includes('neutralWarm'))) return 4;
  if ((ga.includes('neutralLight') && gb.includes('accentEarth')) || (ga.includes('accentEarth') && gb.includes('neutralLight'))) return 4;
  return 2;
}

function occasionMatch(garment, occasion) {
  if (!occasion || occasion === 'All') return 1;
  const text = `${garment.title || ''} ${garment.category || ''} ${garment.season || ''} ${garment.fitNotes || ''} ${garment.brand || ''}`.toLowerCase();
  if (occasion === 'Work') return /blazer|trench|trouser|poplin|shirt|loafer|tote|cashmere|wool/.test(text) ? 4 : 1;
  if (occasion === 'Weekend') return /denim|jean|sneaker|bomber|chore|tee|cap|beanie|cotton/.test(text) ? 4 : 1;
  if (occasion === 'Evening') return /silk|skirt|obsidian|black|leather|loafer|blazer|cashmere/.test(text) ? 4 : 1;
  if (occasion === 'Travel') return /sneaker|beanie|cashmere|trouser|trench|tote|chore|tee/.test(text) ? 4 : 1;
  return 1;
}

function buildStylistNote(pieces, occasion) {
  const names = pieces.map((p) => p.colorName).filter(Boolean);
  const unique = [...new Set(names)].slice(0, 3);
  const paletteDesc = unique.length >= 2 ? `${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}` : unique[0] || 'tonal neutrals';
  const occNotes = {
    Work: `Clean architectural proportions balanced in ${paletteDesc} for quiet office authority.`,
    Weekend: `Relaxed texture contrast pairing ${paletteDesc} with effortless everyday ease.`,
    Evening: `Refined monochrome-leaning drape in ${paletteDesc} built for low-light polish.`,
    Travel: `Breathable layered silhouettes in ${paletteDesc} that transition seamlessly across climates.`,
    All: `Harmonized editorial palette anchored in ${paletteDesc} with balanced volume top to bottom.`,
  };
  return occNotes[occasion] || occNotes.All;
}

export function composeOutfits(garments = [], occasion = 'All') {
  const byCat = {
    outerwear: garments.filter((g) => g.category === 'outerwear'),
    top: garments.filter((g) => g.category === 'top'),
    bottom: garments.filter((g) => g.category === 'bottom'),
    footwear: garments.filter((g) => g.category === 'footwear'),
    headwear: garments.filter((g) => g.category === 'headwear'),
    accessory: garments.filter((g) => g.category === 'accessory'),
  };

  if (!byCat.top.length && !byCat.bottom.length) {
    return [];
  }

  const tops = byCat.top.length ? byCat.top : [null];
  const bottoms = byCat.bottom.length ? byCat.bottom : [null];
  const outerwears = [...byCat.outerwear, null];
  const shoes = byCat.footwear.length ? byCat.footwear : [null];

  const candidates = [];
  for (const top of tops) {
    for (const bottom of bottoms) {
      for (const outer of outerwears) {
        for (const shoe of shoes) {
          const base = [outer, top, bottom, shoe].filter(Boolean);
          if (base.length < 2) continue;
          let score = 0;
          for (const g of base) score += occasionMatch(g, occasion);
          score += scorePair(top, bottom);
          if (outer) score += scorePair(outer, top) + scorePair(outer, bottom) * 0.5;
          if (shoe) score += scorePair(shoe, bottom);
          if (outer) score += 1.5;

          const extra = [];
          if (occasion === 'Weekend' || occasion === 'Travel') {
            if (byCat.headwear.length) extra.push(byCat.headwear[Math.floor(score) % byCat.headwear.length]);
          }
          if (occasion === 'Work' || occasion === 'Evening' || occasion === 'All') {
            if (byCat.accessory.length) extra.push(byCat.accessory[0]);
          }
          const pieces = [...base, ...extra];
          const topShort = (top?.title || '').split(' ').slice(-1)[0] || top?.colorName || '';
          const outerLabel = outer?.colorName || top?.colorName || 'Curated';
          const secondLabel = outer ? topShort || bottom?.colorName || 'Tonal' : bottom?.colorName || 'Edit';
          candidates.push({
            id: pieces.map((p) => p.id).join('__'),
            title:
              occasion === 'All'
                ? `${outerLabel} & ${secondLabel}`
                : `${occasion}: ${outerLabel} & ${secondLabel}`,
            occasion,
            score: Number(score.toFixed(1)),
            stylistNote: buildStylistNote(pieces, occasion),
            garmentIds: pieces.map((p) => p.id),
            pieces: pieces.map((p) => ({
              id: p.id,
              title: p.title,
              brand: p.brand,
              category: p.category,
              colorName: p.colorName,
              colorHex: p.colorHex,
              cutoutUrl: p.cutoutUrl,
            })),
          });
        }
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked = [];
  const usedCombos = new Set();
  for (const c of candidates) {
    const key = c.garmentIds.slice(0, 3).sort().join('|');
    if (usedCombos.has(key)) continue;
    usedCombos.add(key);
    picked.push(c);
    if (picked.length >= 4) break;
  }
  return picked;
}

const ACTIVE_TEXT_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

export const ACTIVE_IMAGE_MODELS = [
  'gemini-nano-banana-3',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-image-preview',
  'gemini-3-pro-image',
  'gemini-3-pro-image-preview',
  'gemini-3.1-flash-lite-image',
  'gemini-2.5-flash-image',
];

async function resolveInputImageBuffer(source) {
  const raw = String(source || '').trim();
  if (!raw) return null;
  const dataMatch = raw.match(/^data:([^;]+);base64,(.+)$/s);
  if (dataMatch) {
    return Buffer.from(dataMatch[2], 'base64');
  }
  // Load bundled public/assets files directly from disk when referenced as /assets/... or own Cloud Run URL
  try {
    let relAssetPath = '';
    if (raw.startsWith('/assets/')) {
      relAssetPath = raw.slice(1);
    } else if (/^https?:\/\//i.test(raw)) {
      const parsed = new URL(raw);
      if (parsed.pathname.startsWith('/assets/') && parsed.hostname.endsWith('.run.app')) {
        relAssetPath = parsed.pathname.slice(1);
      }
    }
    if (relAssetPath) {
      const safePath = path.resolve(PUBLIC_DIR, relAssetPath);
      if (safePath.startsWith(PUBLIC_DIR + path.sep)) {
        return await fs.readFile(safePath);
      }
    }
    if (/^https:\/\//i.test(raw)) {
      const res = await fetch(raw, { signal: AbortSignal.timeout(15000) });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    }
  } catch {
    return null;
  }
  return null;
}

async function normalizeImageForGemini(dataUrl) {
  try {
    const inputBuf = await resolveInputImageBuffer(dataUrl);
    if (!inputBuf) return null;
    const outBuf = await sharp(inputBuf)
      .rotate()
      .resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#FFFFFF' })
      .jpeg({ quality: 90 })
      .toBuffer();
    return { mimeType: 'image/jpeg', data: outBuf.toString('base64') };
  } catch {
    return null;
  }
}

function parseGeminiErrorMessage(errText) {
  try {
    const parsed = JSON.parse(errText);
    return parsed?.error?.message || errText.slice(0, 220);
  } catch {
    return errText.slice(0, 220);
  }
}

function isInvalidKeyError(status, errText) {
  return status === 401 || status === 403 || /API_KEY_INVALID|API key not valid/i.test(errText);
}

async function discoverImageModels(apiKey, excludeSet) {
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const models = Array.isArray(json?.models) ? json.models : [];
    const found = [];
    for (const m of models) {
      const name = String(m?.name || '').replace(/^models\//, '');
      const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      if (!name || excludeSet.has(name)) continue;
      if (!methods.includes('generateContent')) continue;
      if (/imagen-|embedding|tts|live|veo/i.test(name)) continue;
      if (/image|banana/i.test(name)) found.push(name);
    }
    return found.slice(0, 2);
  } catch {
    return [];
  }
}

export async function geminiAnalyzeGarment(imageBase64, apiKey) {
  if (!apiKey) return null;
  const img = await normalizeImageForGemini(imageBase64);
  if (!img) return null;

  const prompt = `Analyze this garment photograph for a luxury digital wardrobe catalog. Respond strictly with valid JSON (no markdown fences):
{
  "title": "Concise luxury catalog name (3-5 words)",
  "brand": "Visible brand or 'Atelier Archive' if unbranded",
  "category": "one of: outerwear, top, bottom, dress, footwear, headwear, accessory",
  "colorName": "Refined fashion color name (e.g. Camel, Oatmeal, Espresso, Slate Navy, Olive)",
  "season": "one of: All-Season, Spring/Summer, Autumn/Winter",
  "fitNotes": "One concise editorial sentence describing silhouette, fabric drape, and styling cues."
}`;

  for (const model of ACTIVE_TEXT_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inlineData: img },
              ],
            },
          ],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        if (isInvalidKeyError(res.status, errText)) return null;
        continue;
      }
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;
      try {
        return JSON.parse(text);
      } catch {
        continue;
      }
    } catch {
      continue;
    }
  }
  return null;
}

export async function geminiValidateModelPhoto(imageBase64, apiKey) {
  if (!apiKey) return null;
  const img = await normalizeImageForGemini(imageBase64);
  if (!img) return null;

  const prompt = `You are a strict virtual try-on photo quality inspector. Inspect this photo carefully and decide whether it is a valid FULL-BODY standing photo of a single person suitable for virtual clothing try-on.
Respond strictly with valid JSON (no markdown fences):
{
  "personDetected": true/false,
  "fullBodyVisible": true/false,
  "headVisible": true/false,
  "feetVisible": true/false,
  "standingUpright": true/false,
  "wellCentered": true/false,
  "lightingGood": true/false,
  "sharpFocus": true/false,
  "silhouetteDetail": "Specific, honest 1-sentence feedback about whether a single person is clearly visible head-to-toe (e.g., mention if head, legs, or shoes are cropped, or if no person is visible).",
  "framingDetail": "Specific 1-sentence feedback on standing pose and vertical framing.",
  "lightingDetail": "Specific 1-sentence feedback on exposure, contrast, and sharpness.",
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
Important:
- Set fullBodyVisible=false if the photo is a selfie, headshot, waist-up crop, knees-up crop, or if feet/shoes or top of head are missing.
- Set standingUpright=true for ANY normal standing photo (including relaxed casual posture, slight head tilt, weight shifted on one leg, hand in pocket, or mirror selfies); only set standingUpright=false if the person is sitting, lying down, or the image itself is rotated sideways/upside-down.
- Set wellCentered=true as long as the person is reasonably visible within the frame (do not fail for minor off-center margins).
- Estimate landmarks as normalized [0..1] fractions of the image width/height based on the ACTUAL person in the photo.`;

  for (const model of ACTIVE_TEXT_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: img }] }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        if (isInvalidKeyError(res.status, errText)) return null;
        continue;
      }
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;
      try {
        return { model, ...JSON.parse(text) };
      } catch {
        continue;
      }
    } catch {
      continue;
    }
  }
  return null;
}

const VALID_CATEGORIES = ['outerwear', 'top', 'bottom', 'dress', 'footwear', 'headwear', 'accessory'];
const VALID_SILHOUETTES = ['fitted', 'tailored', 'relaxed', 'oversized', 'baggy', 'wide-leg', 'cropped'];
const VALID_LENGTHS = ['cropped', 'regular', 'long', 'full-puddle'];

async function callGeminiImageEdit(apiKey, parts, aspectRatio = '3:4') {
  const triedSet = new Set();
  const tryModel = async (model) => {
    triedSet.add(model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const send = (includeImageConfig) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ['IMAGE', 'TEXT'],
            ...(includeImageConfig ? { imageConfig: { aspectRatio } } : {}),
          },
        }),
      });
    try {
      const useImageConfig = model !== 'gemini-2.5-flash-image';
      let res = await send(useImageConfig);
      if (res.status === 400 && useImageConfig) res = await send(false);
      if (!res.ok) {
        const errText = await res.text();
        if (isInvalidKeyError(res.status, errText)) {
          return { fatal: true, code: 'INVALID_TOKEN', message: parseGeminiErrorMessage(errText) };
        }
        return { status: res.status, freeTierBlocked: isFreeTierZeroLimit(res.status, errText) };
      }
      const json = await res.json();
      const candParts = json?.candidates?.[0]?.content?.parts || [];
      const imageParts = candParts.filter((p) => p?.thought !== true && Boolean((p?.inlineData || p?.inline_data)?.data));
      const imgPart = imageParts[imageParts.length - 1];
      if (imgPart) {
        const inline = imgPart.inlineData || imgPart.inline_data;
        const mime = inline.mimeType || inline.mime_type || 'image/png';
        return { ok: true, model, imageBase64: `data:${mime};base64,${inline.data}` };
      }
      return null;
    } catch {
      return null;
    }
  };

  let all404 = true;
  for (const model of ACTIVE_IMAGE_MODELS) {
    const out = await tryModel(model);
    if (out?.ok) return out;
    if (out?.fatal) return { ok: false, code: out.code, message: out.message };
    if (out?.freeTierBlocked) return { ok: false, code: 'BILLING_REQUIRED', message: 'Gemini billing required for Nano Banana image generation.' };
    if (out?.status !== 404) all404 = false;
  }
  if (all404) {
    const discovered = await discoverImageModels(apiKey, triedSet);
    for (const model of discovered) {
      const out = await tryModel(model);
      if (out?.ok) return out;
      if (out?.fatal) return { ok: false, code: out.code, message: out.message };
    }
  }
  return { ok: false, code: 'RENDER_FAILED', message: 'Nano Banana image generation failed.' };
}

export async function geminiDetectGarments(imageBase64, apiKey) {
  if (!apiKey) return { ok: false, code: 'TOKEN_REQUIRED', items: [] };
  const img = await normalizeImageForGemini(imageBase64);
  if (!img) return { ok: false, code: 'INVALID_IMAGE', items: [] };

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
      "fitNotes": "One concise sentence describing exact silhouette, volume, and fabric drape.",
      "visualCue": "Short visual phrase pinpointing THIS exact item in the photo."
    }
  ]
}
Rules:
- Classify wide/loose/puddle pants as "baggy" or "wide-leg" (NOT "tailored"), and boxy/loose jackets or hoodies as "oversized" or "relaxed".
- Treat a matching pair of shoes as ONE footwear item. Return at most 6 distinct items.
- If no wearable clothing/footwear/accessories are visible, return {"items": []}.`;

  for (const model of ACTIVE_TEXT_MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: img }] }],
          generationConfig: { temperature: 0.15, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        if (isInvalidKeyError(res.status, errText)) return { ok: false, code: 'INVALID_TOKEN', items: [] };
        continue;
      }
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;
      try {
        const parsed = JSON.parse(text);
        const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
        const items = rawItems.slice(0, 6).map((item, idx) => {
          const cat = String(item?.category || '').toLowerCase().trim();
          const sil = String(item?.silhouette || '').toLowerCase().trim();
          const len = String(item?.lengthStyle || '').toLowerCase().trim();
          const title = String(item?.title || `Garment ${idx + 1}`).slice(0, 60);
          return {
            id: `det_${Date.now()}_${idx}`,
            title,
            brand: String(item?.brand || 'My Closet').slice(0, 40),
            category: VALID_CATEGORIES.includes(cat) ? cat : 'outerwear',
            silhouette: VALID_SILHOUETTES.includes(sil) ? sil : undefined,
            lengthStyle: VALID_LENGTHS.includes(len) ? len : undefined,
            colorName: String(item?.colorName || 'Charcoal').slice(0, 32),
            colorHex: /^#[0-9a-fA-F]{6}$/.test(String(item?.colorHex || '')) ? String(item?.colorHex) : '#4A4B4E',
            season: String(item?.season || 'All-Season'),
            fitNotes: String(item?.fitNotes || 'Cut out and pressed with Nano Banana.'),
            visualCue: String(item?.visualCue || title).slice(0, 140),
          };
        });
        return { ok: true, model, items };
      } catch {
        continue;
      }
    } catch {
      continue;
    }
  }
  return { ok: false, code: 'VISION_FAILED', items: [] };
}

export async function geminiCreateStudioModel(imageBase64, apiKey) {
  if (!apiKey) return { ok: false, code: 'TOKEN_REQUIRED' };
  const img = await normalizeImageForGemini(imageBase64);
  if (!img) return { ok: false, code: 'INVALID_IMAGE' };

  const prompt = `Transform the EXACT person from this photograph into a full-body, editorial 3D-lit fashion studio avatar cutout reference on a completely flat, solid, uniform pure white #FFFFFF background.
Strict rules:
- Keep the person's EXACT face, facial features, expression, hairstyle, skin tone, gender, height, and real body proportions 100% faithful and recognizable.
- Relight the person with high-end 3-point fashion photography studio lighting (soft directional front-left key light, gentle warm fill, subtle rim highlight along shoulders and hair) so they look three-dimensional, crisp, and naturally sculpted as if standing inside a real luxury lookbook studio.
- Position them standing straight and upright, facing directly forward toward the camera, arms relaxed naturally down at their sides (slight natural gap between arms and torso), legs straight, feet flat and slightly apart, centered horizontally in the 3:4 frame with the top of the head near 6% from the top and the bottom of their shoes near 95% from the top.
- Dress them in simple, sleek, fitted base-layer clothes: a fitted matte warm light-grey/stone-grey crew-neck t-shirt or tank (#CFCBC4 — NOT pure white) and slim matte dark charcoal trousers/leggings with clean neutral low-profile shoes, so jackets, tops, trousers, and footwear can be placed cleanly over them in a virtual fitting room.
- Background MUST be 100% flat, uniform pure white #FFFFFF everywhere around the person (we composite our own 3D studio cyclorama wall and grounded floor shadow behind the transparent cutout) — completely remove the room, wall, mirror, furniture, floor line, gradients, and ALL cast shadows or drop shadows. No text, no borders, no props.`;

  return callGeminiImageEdit(apiKey, [{ text: prompt }, { inlineData: img }], '3:4');
}

export async function geminiDetectModelLandmarks(imageBase64, apiKey) {
  if (!apiKey) return null;
  const img = await normalizeImageForGemini(imageBase64);
  if (!img) return null;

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

  for (const model of ACTIVE_TEXT_MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: img }] }],
          generationConfig: { temperature: 0.05, responseMimeType: 'application/json' },
        }),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;
      return JSON.parse(text);
    } catch {
      continue;
    }
  }
  return null;
}

export async function geminiCutoutGarment(imageBase64, apiKey, categoryHint = '', targetItem = null) {
  if (!apiKey) return { ok: false, code: 'TOKEN_REQUIRED' };
  const img = await normalizeImageForGemini(imageBase64);
  if (!img) return { ok: false, code: 'INVALID_IMAGE' };

  const targetTitle = targetItem?.title ? `${targetItem.colorName ? `${targetItem.colorName} ` : ''}${targetItem.title}` : '';
  const targetCue = targetItem?.visualCue ? ` (${targetItem.visualCue})` : '';
  const silCue = targetItem?.silhouette ? `, ${targetItem.silhouette} silhouette` : '';
  const hintText = targetItem?.category || categoryHint ? ` [category: ${targetItem?.category || categoryHint}${silCue}]` : '';

  // Choose a high-saturation chroma-key backdrop that NEVER collides with white/ivory/cream stripes or collars
  const colorHintStr = `${targetItem?.colorName || ''} ${targetItem?.title || ''} ${targetItem?.visualCue || ''}`;
  const useChromaGreen = /\b(pink|magenta|fuchsia|purple|lavender|plum|violet|rose|berry|burgundy|wine|red)\b/i.test(colorHintStr);
  const chromaHex = useChromaGreen ? '#00FF00' : '#FF00FF';
  const chromaName = useChromaGreen ? 'pure vivid chroma-key green (#00FF00)' : 'pure vivid chroma-key magenta (#FF00FF)';

  const prompt = targetTitle
    ? `This photograph may contain multiple garments or a full outfit. Extract ONLY this single target item: "${targetTitle}"${targetCue}${hintText}.
Render ONLY that single target item as a crisp luxury e-commerce flat-lay / ghost-mannequin studio product photograph centered with generous margin on a completely flat, solid, unlit ${chromaName} background.
Strict rules:
- Completely EXCLUDE and REMOVE every other clothing item, layer, shoe, accessory, person, skin, hands, body parts, hangers, bed, floor, walls, tags, clutter, and ALL cast shadows or drop shadows.
- STRICTLY preserve EVERY stripe, check, plaid, print, white/ivory/cream band, collar, cuff, button, zipper, and stitching with crisp exact edges — keep white and light fabrics neutral and NEVER let the ${chromaHex} background tint or spill onto the garment.
- STRICTLY preserve the garment's true cut, volume, and proportions — if trousers are baggy, wide-leg, or flared, keep the full wide leg width and loose silhouette (do NOT slim or taper them); if a jacket/top is oversized, boxy, or cropped, preserve that exact shape.
- Smooth out heavy wrinkles naturally while keeping the exact original colors and fabric texture.
- Background MUST be 100% uniform flat solid ${chromaHex} everywhere around the item (no gradients, no vignettes, no shadows, no text, no borders).`
    : `Extract ONLY the single primary clothing item, pair of shoes, or fashion accessory${hintText} from this photograph and render it as a clean luxury e-commerce flat-lay / ghost-mannequin studio product photograph centered with generous margin on a completely flat, solid, unlit ${chromaName} background.
Strict rules:
- Completely remove the original background, bed, floor, carpet, furniture, walls, hands, body parts, hangers, price tags, clutter, and ALL cast shadows or drop shadows.
- STRICTLY preserve EVERY stripe, check, plaid, print, white/ivory/cream band, collar, cuff, button, zipper, and stitching with crisp exact edges — keep white and light fabrics neutral and NEVER let the ${chromaHex} background tint or spill onto the garment.
- STRICTLY preserve the garment's true cut, volume, and silhouette — keep baggy/wide-leg trousers wide and loose (do NOT slim or taper them), and keep oversized/boxy or cropped tops/jackets true to their real shape.
- Naturally steam and press heavy wrinkles while faithfully preserving the exact original colors and fabric texture.
- Show the entire garment completely inside the frame with nothing cropped off at any edge.
- Background MUST be 100% uniform flat solid ${chromaHex} everywhere around the item (no gradients, no vignettes, no shadows, no text, no borders).`;

  return callGeminiImageEdit(apiKey, [{ text: prompt }, { inlineData: img }], '3:4');
}

async function normalizeImageBuffer(dataUrl, maxW = 768, maxH = 1024) {
  try {
    const inputBuf = await resolveInputImageBuffer(dataUrl);
    if (!inputBuf) return null;
    return await sharp(inputBuf)
      .rotate()
      .resize({ width: maxW, height: maxH, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#FFFFFF' })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    return null;
  }
}

async function normalizePaddedGarmentBuffer(dataUrl, sizeW = 640, sizeH = 800) {
  try {
    const inputBuf = await resolveInputImageBuffer(dataUrl);
    if (!inputBuf) return null;
    const innerW = Math.round(sizeW * 0.82);
    const innerH = Math.round(sizeH * 0.82);
    const innerBuf = await sharp(inputBuf)
      .rotate()
      .resize({ width: innerW, height: innerH, fit: 'inside' })
      .flatten({ background: '#FFFFFF' })
      .png()
      .toBuffer();

    return await sharp({
      create: {
        width: sizeW,
        height: sizeH,
        channels: 3,
        background: '#FFFFFF',
      },
    })
      .composite([{ input: innerBuf, gravity: 'center' }])
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    return null;
  }
}

export const HF_VTON_SPACES = {
  'flux-3-klein': {
    id: 'flux-3-klein',
    label: 'FLUX 3 Image Klein',
    kind: 'multi_ref',
    baseUrl: 'https://black-forest-labs-flux-3-image-klein.hf.space',
    apiName: 'generate',
  },
  'flux-2-klein': {
    id: 'flux-2-klein',
    label: 'FLUX.2 Klein 9B',
    kind: 'multi_ref',
    baseUrl: 'https://black-forest-labs-flux-2-klein-9b.hf.space',
    apiName: 'generate',
  },
  'fashn-vton-1.5': {
    id: 'fashn-vton-1.5',
    label: 'FASHN VTON v1.5',
    kind: 'vton_pass',
    baseUrl: 'https://fashn-ai-fashn-vton-1-5.hf.space',
    apiName: 'try_on',
  },
  leffa: {
    id: 'leffa',
    label: 'Leffa VTON',
    kind: 'vton_pass',
    baseUrl: 'https://franciszzj-leffa.hf.space',
    apiName: 'leffa_predict_vt',
  },
};

function buildMultiRefTryOnPrompt(garments = [], outfitSummary = '') {
  const ordinals = ['second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
  const clauses = garments.map((g, idx) => {
    const title = String(g.title || '').trim();
    const color = String(g.colorName || '').trim();
    const namePart =
      color && title && !title.toLowerCase().includes(color.toLowerCase())
        ? `${color} ${title}`
        : title || color || 'garment';
    const catPart = g.category ? ` (${g.category})` : '';
    const refLabel = ordinals[idx] ? `the ${ordinals[idx]} image` : `reference image ${idx + 2}`;
    return `the ${namePart}${catPart} from ${refLabel}`;
  });
  const pieceClauses = clauses.length > 0 ? clauses.join(', ') : outfitSummary || 'the selected garments';
  return `Create a photorealistic luxury fashion editorial full-body studio photograph using the first image as the exact person canvas. Keep the exact face, facial features, hair, skin tone, body proportions, and standing pose of the person in the first image unchanged. Dress the person naturally in the complete outfit from the reference images: ${pieceClauses}. Preserve every garment's exact color, fabric texture, buttons, collar, length, and tailored silhouette with natural creases, realistic layering, and proper fit on the body. Place the person against a seamless bright pure white #FFFFFF studio backdrop with soft even diffused fashion daylight and subtle natural ground shadow. No text, no watermarks, no borders, no extra objects.`;
}

function selectTryOnPasses(garments = [], garmentImages = []) {
  const normalized =
    Array.isArray(garments) && garments.length > 0
      ? garments.filter((g) => g && g.imageBase64)
      : (Array.isArray(garmentImages) ? garmentImages : [])
          .filter(Boolean)
          .map((img) => ({ imageBase64: img, category: 'top', title: 'Garment' }));

  const dress = normalized.find((g) => g.category === 'dress');
  if (dress) {
    return [{ ...dress, slot: 'dress' }];
  }

  const passes = [];
  const outerwear = normalized.find((g) => g.category === 'outerwear');
  const top = normalized.find((g) => g.category === 'top');
  const upper = outerwear || top;
  if (upper) {
    passes.push({ ...upper, slot: 'upper' });
  }
  const isLongCoat = Boolean(upper && /trench|overcoat|long coat|maxi|duster/i.test(upper.title || ''));
  if (!isLongCoat) {
    const bottom = normalized.find((g) => g.category === 'bottom');
    if (bottom) {
      passes.push({ ...bottom, slot: 'lower' });
    }
  }
  return passes;
}

async function throwSpaceHttpError(space, res, stage) {
  const body = await res.text().catch(() => '');
  const err = new Error(`${space.label} ${stage} failed (HTTP ${res.status}): ${body.slice(0, 180)}`);
  if (res.status === 401 || res.status === 403) err.auth = true;
  if (res.status === 429 || /ZeroGPU|quota/i.test(body)) err.quota = true;
  throw err;
}

async function fetchSpaceDep(space, hfHeaders) {
  const cfgRes = await fetch(`${space.baseUrl}/config`, {
    headers: hfHeaders,
    signal: AbortSignal.timeout(15000),
  });
  if (!cfgRes.ok) await throwSpaceHttpError(space, cfgRes, 'config');
  const cfg = await cfgRes.json();
  const deps = Array.isArray(cfg?.dependencies) ? cfg.dependencies : [];
  const dep = deps.find((d) => d?.api_name === space.apiName || d?.api_name === `/${space.apiName}`);
  if (!dep || typeof dep.id !== 'number') {
    throw new Error(`${space.label} endpoint "${space.apiName}" not found in Space config.`);
  }
  return dep;
}

async function uploadGradioFile(space, buf, filename, hfHeaders) {
  const form = new FormData();
  form.append('files', new Blob([buf], { type: 'image/jpeg' }), filename);
  const upRes = await fetch(`${space.baseUrl}/gradio_api/upload`, {
    method: 'POST',
    headers: hfHeaders,
    body: form,
    signal: AbortSignal.timeout(20000),
  });
  if (!upRes.ok) await throwSpaceHttpError(space, upRes, 'upload');
  const paths = await upRes.json();
  if (!Array.isArray(paths) || !paths[0]) {
    throw new Error(`${space.label} upload returned no file path.`);
  }
  return {
    path: paths[0],
    meta: { _type: 'gradio.FileData' },
    orig_name: filename,
  };
}

async function joinAndFetchGradioImage(space, dep, data, hfHeaders, streamTimeoutMs = 120000) {
  const sessionHash = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const joinBody = {
    data,
    fn_index: dep.id,
    ...(dep.trigger_id !== undefined && dep.trigger_id !== null ? { trigger_id: dep.trigger_id } : {}),
    session_hash: sessionHash,
  };

  const joinRes = await fetch(`${space.baseUrl}/gradio_api/queue/join`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...hfHeaders,
    },
    body: JSON.stringify(joinBody),
    signal: AbortSignal.timeout(15000),
  });
  if (!joinRes.ok) await throwSpaceHttpError(space, joinRes, 'queue');

  const streamRes = await fetch(`${space.baseUrl}/gradio_api/queue/data?session_hash=${encodeURIComponent(sessionHash)}`, {
    headers: hfHeaders,
    signal: AbortSignal.timeout(streamTimeoutMs),
  });
  if (!streamRes.ok) await throwSpaceHttpError(space, streamRes, 'stream');

  const sseText = await streamRes.text();
  let completed = null;
  for (const rawLine of sseText.split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) continue;
    const jsonStr = line.slice(5).trim();
    if (!jsonStr) continue;
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed?.msg === 'process_completed') {
        completed = parsed;
        break;
      }
    } catch {
      // ignore non-JSON heartbeat lines
    }
  }

  if (!completed) {
    throw new Error(`${space.label} queue stream ended before completing.`);
  }
  if (completed.success === false) {
    const errMsg = String(completed.output?.error || completed.title || 'Virtual try-on failed.');
    const err = new Error(errMsg);
    if (/ZeroGPU|quota/i.test(errMsg)) err.quota = true;
    if (/401|403|unauthorized|invalid token/i.test(errMsg)) err.auth = true;
    throw err;
  }

  const first = completed.output?.data?.[0];
  const rawUrl =
    first?.url ||
    (first?.path ? `${space.baseUrl}/gradio_api/file=${encodeURIComponent(first.path).replace(/%2F/g, '/')}` : '');

  if (!rawUrl || !rawUrl.startsWith(`${space.baseUrl}/`)) {
    throw new Error(`${space.label} returned an invalid or disallowed output URL.`);
  }

  const imgRes = await fetch(rawUrl, {
    headers: hfHeaders,
    signal: AbortSignal.timeout(25000),
  });
  if (!imgRes.ok) await throwSpaceHttpError(space, imgRes, 'output fetch');
  const rawBuf = Buffer.from(await imgRes.arrayBuffer());
  return sharp(rawBuf)
    .flatten({ background: '#FFFFFF' })
    .jpeg({ quality: 92 })
    .toBuffer();
}

async function runGradioMultiRefPass(space, personBuf, garmentBufs, prompt, hfToken) {
  const hfHeaders = {
    'X-HF-Authorization': `Bearer ${hfToken}`,
  };
  const dep = await fetchSpaceDep(space, hfHeaders);
  const [personFile, ...garmentFiles] = await Promise.all([
    uploadGradioFile(space, personBuf, 'person.jpg', hfHeaders),
    ...garmentBufs.map((buf, idx) => uploadGradioFile(space, buf, `garment_${idx + 1}.jpg`, hfHeaders)),
  ]);

  const gallery = [
    { image: personFile, caption: null },
    ...garmentFiles.map((gf) => ({ image: gf, caption: null })),
  ];

  const data =
    space.id === 'flux-3-klein'
      ? [prompt, gallery, 'Distilled (16 steps)', 42, false, 768, 1024, 16, 1.0, false]
      : [prompt, gallery, 'Distilled (4 steps)', 42, false, 768, 1024, 4, 1.0, false];

  return joinAndFetchGradioImage(space, dep, data, hfHeaders, 120000);
}

async function runGradioQueuePass(space, personBuf, garmentBuf, slot, hfToken) {
  const hfHeaders = {
    'X-HF-Authorization': `Bearer ${hfToken}`,
  };
  const dep = await fetchSpaceDep(space, hfHeaders);
  const [personFile, garmentFile] = await Promise.all([
    uploadGradioFile(space, personBuf, 'person.jpg', hfHeaders),
    uploadGradioFile(space, garmentBuf, 'garment.jpg', hfHeaders),
  ]);

  let data;
  if (space.id === 'fashn-vton-1.5') {
    const cat = slot === 'dress' ? 'one-pieces' : slot === 'lower' ? 'bottoms' : 'tops';
    data = [personFile, garmentFile, cat, 'flat-lay', 50, 1.5, 42, true];
  } else {
    const gType = slot === 'dress' ? 'dresses' : slot === 'lower' ? 'lower_body' : 'upper_body';
    data = [personFile, garmentFile, true, 25, 2.5, 42, 'dress_code', gType, false];
  }

  return joinAndFetchGradioImage(space, dep, data, hfHeaders, 95000);
}

export async function huggingfaceVirtualTryOn({
  modelImageBase64,
  garments = [],
  garmentImages = [],
  outfitSummary = '',
  hfToken,
  preferredSpace = 'auto',
}) {
  const token = String(hfToken || '').trim();
  if (!token) {
    return {
      ok: false,
      code: 'TOKEN_REQUIRED',
      mode: 'composite_fallback',
      message:
        'Add a free Hugging Face Read token (hf_…) in Studio Preferences to run photorealistic Free Virtual Try-On (~5 min/day free GPU quota, no billing required).',
    };
  }

  const normalizedGarments =
    Array.isArray(garments) && garments.length > 0
      ? garments.filter((g) => g && g.imageBase64).slice(0, 5)
      : (Array.isArray(garmentImages) ? garmentImages : [])
          .filter(Boolean)
          .slice(0, 5)
          .map((img) => ({ imageBase64: img, category: 'top', title: 'Garment' }));

  if (!normalizedGarments.length) {
    return {
      ok: false,
      code: 'UNSUPPORTED_CATEGORY',
      mode: 'composite_fallback',
      message: 'Equip at least one garment from the rack before rendering.',
    };
  }

  const spaceOrderMap = {
    'flux-3-klein': [HF_VTON_SPACES['flux-3-klein'], HF_VTON_SPACES['flux-2-klein'], HF_VTON_SPACES['fashn-vton-1.5']],
    'flux-2-klein': [HF_VTON_SPACES['flux-2-klein'], HF_VTON_SPACES['flux-3-klein'], HF_VTON_SPACES['fashn-vton-1.5']],
    'fashn-vton-1.5': [HF_VTON_SPACES['fashn-vton-1.5'], HF_VTON_SPACES.leffa],
    leffa: [HF_VTON_SPACES.leffa, HF_VTON_SPACES['fashn-vton-1.5']],
    auto: [
      HF_VTON_SPACES['flux-3-klein'],
      HF_VTON_SPACES['flux-2-klein'],
      HF_VTON_SPACES['fashn-vton-1.5'],
      HF_VTON_SPACES.leffa,
    ],
  };
  const orderedSpaces = spaceOrderMap[preferredSpace] || spaceOrderMap.auto;

  const hasMultiRef = orderedSpaces.some((s) => s.kind === 'multi_ref');
  const vtonPasses = selectTryOnPasses(normalizedGarments, garmentImages);
  if (!hasMultiRef && !vtonPasses.length) {
    return {
      ok: false,
      code: 'UNSUPPORTED_CATEGORY',
      mode: 'composite_fallback',
      message:
        'Single-garment VTON engines render tops, outerwear, dresses, and bottoms. Equip one of those or switch to FLUX 3 Image Klein for full outfits including hats, shoes, and bags.',
    };
  }

  let cachedMultiRefPersonBuf = null;
  let cachedMultiRefGarments = null;
  let cachedVtonPersonBuf = null;
  let cachedVtonPasses = null;

  const attempts = [];
  let quotaFailures = 0;

  for (const space of orderedSpaces) {
    try {
      if (space.kind === 'multi_ref') {
        if (!cachedMultiRefPersonBuf) {
          cachedMultiRefPersonBuf = await normalizeImageBuffer(modelImageBase64, 576, 768);
          if (!cachedMultiRefPersonBuf) {
            return {
              ok: false,
              code: 'INVALID_IMAGE',
              mode: 'composite_fallback',
              message: 'Could not read the active model photograph. Please choose a valid model image.',
            };
          }
        }
        if (!cachedMultiRefGarments) {
          const validPairs = [];
          for (const g of normalizedGarments) {
            const gBuf = await normalizePaddedGarmentBuffer(g.imageBase64, 512, 640);
            if (gBuf) validPairs.push({ meta: g, buf: gBuf });
          }
          if (!validPairs.length) {
            return {
              ok: false,
              code: 'INVALID_IMAGE',
              mode: 'composite_fallback',
              message: 'Could not read the selected garment cutout images.',
            };
          }
          cachedMultiRefGarments = validPairs;
        }
        const prompt = buildMultiRefTryOnPrompt(
          cachedMultiRefGarments.map((x) => x.meta),
          outfitSummary
        );
        const outBuf = await runGradioMultiRefPass(
          space,
          cachedMultiRefPersonBuf,
          cachedMultiRefGarments.map((x) => x.buf),
          prompt,
          token
        );
        return {
          ok: true,
          mode: 'hf_vton',
          model: space.label,
          passes: 1,
          imageUrl: `data:image/jpeg;base64,${outBuf.toString('base64')}`,
        };
      }

      // vton_pass fallback (FASHN v1.5 / Leffa)
      if (!vtonPasses.length) {
        attempts.push({
          model: space.id,
          reason: 'No upper/lower/dress garment equipped for single-garment VTON pass.',
          quota: false,
          auth: false,
        });
        continue;
      }
      if (!cachedVtonPersonBuf) {
        cachedVtonPersonBuf = await normalizeImageBuffer(modelImageBase64, 768, 1024);
        if (!cachedVtonPersonBuf) {
          return {
            ok: false,
            code: 'INVALID_IMAGE',
            mode: 'composite_fallback',
            message: 'Could not read the active model photograph. Please choose a valid model image.',
          };
        }
      }
      if (!cachedVtonPasses) {
        const prepared = [];
        for (const p of vtonPasses) {
          const gBuf = await normalizePaddedGarmentBuffer(p.imageBase64, 640, 800);
          if (gBuf) prepared.push({ slot: p.slot, title: p.title || p.slot, garmentBuf: gBuf });
        }
        if (!prepared.length) {
          return {
            ok: false,
            code: 'INVALID_IMAGE',
            mode: 'composite_fallback',
            message: 'Could not read the selected garment cutout images.',
          };
        }
        cachedVtonPasses = prepared;
      }

      let currentPersonBuf = cachedVtonPersonBuf;
      for (const pass of cachedVtonPasses) {
        currentPersonBuf = await runGradioQueuePass(space, currentPersonBuf, pass.garmentBuf, pass.slot, token);
      }
      return {
        ok: true,
        mode: 'hf_vton',
        model: space.label,
        passes: cachedVtonPasses.length,
        imageUrl: `data:image/jpeg;base64,${currentPersonBuf.toString('base64')}`,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      attempts.push({
        model: space.id,
        reason: reason.slice(0, 220),
        quota: Boolean(err?.quota),
        auth: Boolean(err?.auth),
      });
      if (err?.auth) {
        return {
          ok: false,
          code: 'INVALID_TOKEN',
          mode: 'composite_fallback',
          message: `Invalid or unauthorized Hugging Face token: ${reason.slice(0, 180)}`,
          attempts,
        };
      }
      if (err?.quota) quotaFailures += 1;
    }
  }

  if (quotaFailures > 0 && quotaFailures === attempts.length) {
    return {
      ok: false,
      code: 'QUOTA_EXCEEDED',
      mode: 'composite_fallback',
      message:
        'Daily free Hugging Face ZeroGPU quota reached (resets every 24h) or token not recognized. Verify your token at huggingface.co/settings/tokens, or switch to Gemini (AI Ultra / Paid) in Studio Preferences.',
      attempts,
    };
  }

  const lastErr = attempts[attempts.length - 1];
  return {
    ok: false,
    code: 'RENDER_FAILED',
    mode: 'composite_fallback',
    message: lastErr
      ? `Free Virtual Try-On failed (${lastErr.model}): ${lastErr.reason}`
      : 'Free Virtual Try-On is temporarily unavailable.',
    attempts,
  };
}

function isFreeTierZeroLimit(status, errText) {
  return status === 429 && /free_tier/i.test(errText) && /limit:\s*0\b/i.test(errText);
}

export async function geminiVirtualTryOn({ modelImageBase64, garmentImages = [], outfitSummary = '', wearingInstructions = '', apiKey, preferredModel }) {
  if (!apiKey) {
    return {
      ok: false,
      code: 'TOKEN_REQUIRED',
      mode: 'composite_fallback',
      message: 'Server AI try-on is not configured yet. Please contact the studio administrator.',
    };
  }

  const stylingBlock = wearingInstructions
    ? `\n\nExact garment silhouette & wearing rules (MUST FOLLOW STRICTLY):\n${wearingInstructions}`
    : '';

  const parts = [
    {
      text: `Create a photorealistic luxury fashion editorial full-body studio photograph showing the exact person from the first image wearing the exact clothing items from the following images (${outfitSummary}). Keep the person's face, hair, body proportions, and neutral standing pose completely faithful to the first photo. Place them standing naturally inside a refined 3D architectural infinity-cove photo studio (warm alabaster plaster backdrop #F3F0EA curving seamlessly into a subtle studio floor with soft directional daylight and realistic natural contact shadows beneath their shoes). STRICTLY preserve the exact fabrics, colors, buttons, and REAL garment silhouettes and volumes — baggy, wide-leg, or oversized pieces must keep their full loose, roomy shape and natural drape over shoes/waistbands (never slim, taper, or force baggy garments into a tight fit).${stylingBlock} No text, no borders, no props.`,
    },
  ];
  const modelPart = await normalizeImageForGemini(modelImageBase64);
  if (modelPart) parts.push({ inlineData: modelPart });
  const garmentParts = await Promise.all(garmentImages.slice(0, 5).map((g) => normalizeImageForGemini(g)));
  for (const gp of garmentParts) {
    if (gp) parts.push({ inlineData: gp });
  }

  const preferred = preferredModel && ACTIVE_IMAGE_MODELS.includes(preferredModel) ? preferredModel : null;
  const modelsToTry = preferred
    ? [preferred, ...ACTIVE_IMAGE_MODELS.filter((m) => m !== preferred)]
    : [...ACTIVE_IMAGE_MODELS];

  const attempts = [];
  const triedSet = new Set();

  const tryModel = async (model) => {
    triedSet.add(model);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const send = (includeImageConfig) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ['IMAGE', 'TEXT'],
            ...(includeImageConfig ? { imageConfig: { aspectRatio: '3:4' } } : {}),
          },
        }),
      });

    try {
      const useImageConfig = model !== 'gemini-2.5-flash-image';
      let res = await send(useImageConfig);
      if (res.status === 400 && useImageConfig) {
        res = await send(false);
      }

      if (!res.ok) {
        const errText = await res.text();
        const reason = parseGeminiErrorMessage(errText);
        const freeTierBlocked = isFreeTierZeroLimit(res.status, errText);
        attempts.push({ model, status: res.status, reason, ...(freeTierBlocked ? { freeTierBlocked: true } : {}) });
        if (isInvalidKeyError(res.status, errText)) {
          return { fatal: true, code: 'INVALID_TOKEN', message: `Invalid or unauthorized Gemini API key (${res.status}): ${reason}` };
        }
        return { freeTierBlocked };
      }
      const json = await res.json();
      const candParts = json?.candidates?.[0]?.content?.parts || [];
      const imageParts = candParts.filter((p) => {
        if (p?.thought === true) return false;
        const inline = p?.inlineData || p?.inline_data;
        return Boolean(inline?.data);
      });
      const imgPart = imageParts[imageParts.length - 1];
      if (imgPart) {
        const inline = imgPart.inlineData || imgPart.inline_data;
        const mime = inline.mimeType || inline.mime_type || 'image/png';
        return {
          ok: true,
          mode: 'gemini_image',
          model,
          imageUrl: `data:${mime};base64,${inline.data}`,
        };
      }
      attempts.push({ model, status: res.status, reason: 'No image data returned in model response.' });
      return null;
    } catch (err) {
      attempts.push({
        model,
        status: 0,
        reason: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  };

  let freeTierBlockedCount = 0;
  let triedLiteAfterBlock = false;

  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    if (freeTierBlockedCount > 0) {
      if (preferred && i === 1) break;
      if (freeTierBlockedCount >= 2) break;
      if (model !== 'gemini-3.1-flash-lite-image') {
        if (!triedLiteAfterBlock && !triedSet.has('gemini-3.1-flash-lite-image')) {
          triedLiteAfterBlock = true;
          const liteOut = await tryModel('gemini-3.1-flash-lite-image');
          if (liteOut?.fatal) {
            return { ok: false, code: liteOut.code, mode: 'composite_fallback', message: liteOut.message, attempts };
          }
          if (liteOut?.ok) return liteOut;
          if (liteOut?.freeTierBlocked) freeTierBlockedCount += 1;
        }
        break;
      }
      triedLiteAfterBlock = true;
    }

    const out = await tryModel(model);
    if (out?.fatal) {
      return { ok: false, code: out.code, mode: 'composite_fallback', message: out.message, attempts };
    }
    if (out?.ok) return out;
    if (out?.freeTierBlocked) freeTierBlockedCount += 1;
  }

  // Dynamic fallback if every hardcoded model returned 404
  if (attempts.length > 0 && attempts.every((a) => a.status === 404)) {
    const discovered = await discoverImageModels(apiKey, triedSet);
    for (const model of discovered) {
      const out = await tryModel(model);
      if (out?.fatal) {
        return { ok: false, code: out.code, mode: 'composite_fallback', message: out.message, attempts };
      }
      if (out?.ok) return out;
    }
  }

  if (freeTierBlockedCount > 0) {
    return {
      ok: false,
      code: 'BILLING_REQUIRED',
      mode: 'composite_fallback',
      message:
        'Google AI Studio Free Tier has 0 quota for Gemini image generation (limit: 0 across all Nano Banana models — waiting will not unlock it). Switch to Free Virtual Try-On in Studio Preferences with a free Hugging Face token (no billing needed), or enable Pay-as-you-go billing in Google AI Studio (~$0.034/render).',
      attempts,
    };
  }

  const quotaHit = attempts.find((a) => a.status === 429 || /RESOURCE_EXHAUSTED|quota|billing/i.test(a.reason));
  if (quotaHit) {
    return {
      ok: false,
      code: 'RATE_LIMITED',
      mode: 'composite_fallback',
      message: `Rate limited on ${quotaHit.model} (${quotaHit.status}): ${String(quotaHit.reason).slice(0, 240)}`,
      attempts,
    };
  }

  const summaryMessage = attempts.length
    ? `AI render failed across available image models. Last error (${attempts[attempts.length - 1].model}, HTTP ${attempts[attempts.length - 1].status}): ${String(attempts[attempts.length - 1].reason).slice(0, 240)}`
    : 'Image generation model unavailable for this API key.';

  return {
    ok: false,
    code: 'RENDER_FAILED',
    mode: 'composite_fallback',
    message: summaryMessage,
    attempts,
  };
}

export async function runVirtualTryOn({
  provider = 'auto',
  modelImageBase64,
  garments = [],
  garmentImages = [],
  outfitSummary = '',
  wearingInstructions = '',
  geminiApiKey = '',
  preferredModel,
  hfToken = '',
  hfSpace = 'auto',
}) {
  if (provider === 'huggingface') {
    return huggingfaceVirtualTryOn({ modelImageBase64, garments, garmentImages, outfitSummary, hfToken, preferredSpace: hfSpace });
  }
  if (provider === 'gemini') {
    return geminiVirtualTryOn({ modelImageBase64, garmentImages, outfitSummary, wearingInstructions, apiKey: geminiApiKey, preferredModel });
  }

  // auto mode
  if (hfToken && !geminiApiKey) {
    return huggingfaceVirtualTryOn({ modelImageBase64, garments, garmentImages, outfitSummary, hfToken, preferredSpace: hfSpace });
  }
  if (geminiApiKey) {
    const geminiRes = await geminiVirtualTryOn({ modelImageBase64, garmentImages, outfitSummary, wearingInstructions, apiKey: geminiApiKey, preferredModel });
    if (!geminiRes.ok && geminiRes.code === 'BILLING_REQUIRED' && hfToken) {
      return huggingfaceVirtualTryOn({ modelImageBase64, garments, garmentImages, outfitSummary, hfToken, preferredSpace: hfSpace });
    }
    return geminiRes;
  }

  return {
    ok: false,
    code: 'TOKEN_REQUIRED',
    mode: 'composite_fallback',
    message:
      'Open Studio Preferences to add a free Hugging Face Read token (no billing required) or a billed Google AI Studio key for photorealistic AI Editorial portraits.',
  };
}

