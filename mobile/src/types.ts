export type GarmentCategory =
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'headwear'
  | 'accessory';

export type GarmentSilhouette =
  | 'fitted'
  | 'tailored'
  | 'relaxed'
  | 'oversized'
  | 'baggy'
  | 'wide-leg'
  | 'cropped';

export type GarmentLength = 'cropped' | 'regular' | 'long' | 'full-puddle';

export interface FitAdjust {
  scale: number;
  offsetX: number;
  offsetY: number;
  tuck: boolean;
  silhouette?: GarmentSilhouette;
  lengthStyle?: GarmentLength;
}

export interface ModelLandmarks {
  headTopY: number;
  chinY: number;
  shoulderY: number;
  waistY: number;
  hipY: number;
  ankleY: number;
  shoulderWidthRatio: number;
  centerX: number;
}

export interface UserModel {
  id: string;
  label?: string;
  photoUrl: string;
  heightCm: number;
  bodyFit: 'Tailored' | 'Relaxed' | 'Oversized';
  landmarks: ModelLandmarks;
  templateId?: string;
}

export interface Garment {
  id: string;
  ownerId: string;
  creatorHandle: string;
  title: string;
  brand: string;
  category: GarmentCategory;
  colorHex: string;
  colorName: string;
  season: string;
  priceUsd: number;
  storeName: string;
  sourceUrl: string;
  size: string;
  fitNotes: string;
  cutoutUrl: string;
  originalUrl: string;
  pressedScore: number;
  silhouette?: GarmentSilhouette;
  lengthStyle?: GarmentLength;
  fitAdjust: FitAdjust;
  isPublic: boolean;
  isFeatured: boolean;
  isWishlist: boolean;
}

export interface CreatorProfile {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  styleTags: string[];
  isPublicCloset: boolean;
}

export interface Lookbook {
  id: string;
  creatorHandle: string;
  title: string;
  occasion: string;
  stylistNote: string;
  garmentIds: string[];
  modelTemplate?: string;
}

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  handle?: string;
}

export interface SavedLook {
  id: string;
  title: string;
  createdAt: number;
  garmentIds: string[];
  aiRenderUrl?: string;
  modelPhotoUrl?: string;
}

export interface ModelValidationCheck {
  id: 'resolution' | 'framing' | 'lighting' | 'silhouette';
  label: string;
  passed: boolean;
  detail: string;
}

export interface ModelValidationResult {
  ok: boolean;
  valid: boolean;
  score: number;
  summary: string;
  checks: ModelValidationCheck[];
  processed: {
    photoUrl: string;
    width: number;
    height: number;
    byteSize: number;
    landmarks: ModelLandmarks;
  } | null;
}
