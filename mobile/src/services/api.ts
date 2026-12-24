import { API_BASE_URL } from '../constants/theme';
import type {
  CreatorProfile,
  Garment,
  Lookbook,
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

export async function validateModelPhoto(imageBase64: string): Promise<ModelValidationResult> {
  const res = await fetch(`${API_BASE_URL}/api/ai/validate-model`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64 }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not validate photo.');
  return data;
}

export async function pressGarmentPhoto(payload: {
  imageBase64: string;
  categoryHint?: string;
  pressStrength?: number;
  geminiApiKey?: string;
}) {
  const { geminiApiKey, ...body } = payload;
  const res = await fetch(`${API_BASE_URL}/api/ai/press-garment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(geminiApiKey ? { 'X-Gemini-Api-Key': geminiApiKey } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || 'Could not process clothing photo.');
  return data;
}

export async function runVirtualTryOn(payload: {
  provider: 'huggingface' | 'gemini';
  modelImageBase64: string;
  garments: Array<{ imageBase64: string; category: string; title?: string; colorName?: string }>;
  outfitSummary: string;
  hfToken?: string;
  hfSpace?: string;
  geminiApiKey?: string;
  preferredModel?: string;
}) {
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
