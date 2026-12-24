export type GarmentCategory =
  | 'outerwear'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'footwear'
  | 'headwear'
  | 'accessory';

export interface FitAdjust {
  scale: number;
  offsetX: number;
  offsetY: number;
  tuck: boolean;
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
  subtitle?: string;
  ownerId?: string;
  photoUrl: string;
  heightCm: number;
  bodyFit: 'Tailored' | 'Relaxed' | 'Oversized';
  landmarks: ModelLandmarks;
  templateId?: string;
  updatedAt?: number;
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
  fitAdjust: FitAdjust;
  isPublic: boolean;
  isFeatured: boolean;
  isWishlist: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CreatorProfile {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  styleTags: string[];
  isPublicCloset: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Lookbook {
  id: string;
  ownerId: string;
  creatorHandle: string;
  title: string;
  occasion: string;
  stylistNote: string;
  garmentIds: string[];
  modelTemplate: string;
  isPublic: boolean;
  isFeatured: boolean;
  likesCount: number;
  createdAt: number;
}

export interface ReferralEvent {
  id: string;
  garmentId: string;
  garmentTitle?: string;
  creatorId: string;
  creatorHandle: string;
  eventType: 'try_on' | 'shop_click';
  priceUsd: number;
  createdAt: number;
}

export interface SimulatorItem {
  id: string;
  storeDomain: string;
  storeName: string;
  breadcrumb: string;
  title: string;
  brand: string;
  priceUsd: number;
  category: GarmentCategory;
  colorHex: string;
  colorName: string;
  sizes: string[];
  imageUrl: string;
  cutoutUrl: string;
  sourceUrl: string;
  description: string;
}

export interface StyledOutfitSuggestion {
  id: string;
  title: string;
  occasion: string;
  score: number;
  stylistNote: string;
  garmentIds: string[];
  pieces: Array<{
    id: string;
    title: string;
    brand: string;
    category: GarmentCategory;
    colorName: string;
    colorHex: string;
    cutoutUrl: string;
  }>;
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

export type ActiveTab = 'studio' | 'wardrobe' | 'marketplace' | 'extension';
export type BackdropMode = 'pure-white' | 'alabaster' | 'original';
