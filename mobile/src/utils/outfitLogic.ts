import type {
  FitAdjust,
  Garment,
  GarmentCategory,
  GarmentLength,
  GarmentSilhouette,
} from '../types';

export interface ResolvedGarmentFit {
  silhouette: GarmentSilhouette;
  lengthStyle: GarmentLength;
  tuck: boolean;
  scale: number;
  offsetX: number;
  offsetY: number;
  isLongCoat: boolean;
  isBlazer: boolean;
  isSkirt: boolean;
  isShorts: boolean;
  isBaggyOrWide: boolean;
}

export function inferGarmentSilhouette(
  garment: Pick<Garment, 'title' | 'category' | 'fitNotes' | 'silhouette' | 'fitAdjust'>,
  override?: FitAdjust
): GarmentSilhouette {
  if (override?.silhouette) return override.silhouette;
  if (garment.fitAdjust?.silhouette) return garment.fitAdjust.silhouette;
  if (garment.silhouette) return garment.silhouette;

  const text = `${garment.title || ''} ${garment.fitNotes || ''}`.toLowerCase();
  if (/\bbaggy\b|parachute|skater|slouchy|jnco|extra[\s-]?wide|puddle/.test(text)) return 'baggy';
  if (/wide[\s-]?leg|palazzo|culotte|barrel|balloon|pleated wide|loose[\s-]?fit|flare/.test(text)) return 'wide-leg';
  if (/oversized|boxy|drop[\s-]?shoulder|boyfriend/.test(text)) return 'oversized';
  if (/\bcropped\b|\bcrop\b|bomber|biker|moto/.test(text) && garment.category !== 'bottom') return 'cropped';
  if (/\bslim\b|skinny|fitted|bodycon|tight|compression|tailored slim/.test(text)) return 'fitted';
  if (/relaxed|easy|straight|chore|hoodie|sweat|cargo|knit|cardigan/.test(text)) return 'relaxed';
  if (/blazer|trench|poplin|trouser|suit|tailored/.test(text)) return 'tailored';

  return garment.category === 'bottom' ? 'relaxed' : 'tailored';
}

export function inferGarmentLength(
  garment: Pick<Garment, 'title' | 'category' | 'fitNotes' | 'lengthStyle' | 'fitAdjust'>,
  override?: FitAdjust
): GarmentLength {
  if (override?.lengthStyle) return override.lengthStyle;
  if (garment.fitAdjust?.lengthStyle) return garment.fitAdjust.lengthStyle;
  if (garment.lengthStyle) return garment.lengthStyle;

  const text = `${garment.title || ''} ${garment.fitNotes || ''}`.toLowerCase();
  if (/puddle|stack|extra[\s-]?long|floor[\s-]?length|baggy/.test(text)) return 'full-puddle';
  if (/trench|overcoat|maxi|duster|long coat|midi/.test(text)) return 'long';
  if (/cropped|crop|short|bermuda|mini|ankle|7\/8|bomber/.test(text)) return 'cropped';
  return 'regular';
}

export function resolveGarmentFit(
  garment: Garment,
  equipped: Partial<Record<GarmentCategory, Garment>>,
  fitOverrides: Record<string, FitAdjust>
): ResolvedGarmentFit {
  const override = fitOverrides[garment.id];
  const base = override || garment.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: false };
  const silhouette = inferGarmentSilhouette(garment, override);
  const lengthStyle = inferGarmentLength(garment, override);
  const text = `${garment.title || ''} ${garment.fitNotes || ''}`.toLowerCase();

  const isLongCoat = garment.category === 'outerwear' && (/trench|long|overcoat|maxi|duster/.test(text) || lengthStyle === 'long');
  const isBlazer = garment.category === 'outerwear' && /blazer|suit/.test(text);
  const isSkirt = garment.category === 'bottom' && /skirt/.test(text);
  const isShorts = garment.category === 'bottom' && /\bshorts?\b|bermuda/.test(text);
  const isBaggyOrWide = silhouette === 'baggy' || silhouette === 'wide-leg' || silhouette === 'oversized';

  // Intelligent default tucking logic when user hasn't explicitly overridden it:
  // - Fitted/tailored shirts & tops tuck neatly into high-waist/wide-leg/baggy bottoms or under outerwear
  // - Oversized/baggy hoodies, chunky knits, and cropped tops stay untucked so their shape stays intact
  let tuck = Boolean(base.tuck);
  if (override === undefined && garment.category === 'top') {
    const isHoodieOrSweater = /hoodie|sweatshirt|sweater|pullover|knit|cardigan|overshirt/.test(text);
    if (isHoodieOrSweater || silhouette === 'oversized' || silhouette === 'baggy' || silhouette === 'cropped') {
      tuck = false;
    } else if (equipped.bottom) {
      const bottomFit = inferGarmentSilhouette(equipped.bottom, fitOverrides[equipped.bottom.id]);
      tuck = bottomFit === 'wide-leg' || bottomFit === 'baggy' || bottomFit === 'tailored' || Boolean(equipped.outerwear);
    }
  }

  return {
    silhouette,
    lengthStyle,
    tuck,
    scale: base.scale || 1,
    offsetX: base.offsetX || 0,
    offsetY: base.offsetY || 0,
    isLongCoat,
    isBlazer,
    isSkirt,
    isShorts,
    isBaggyOrWide,
  };
}

/**
 * Computes realistic z-order layering based on how the equipped outfit is worn:
 * - Tucked tops sit behind the trouser/skirt waistband
 * - Untucked tops drape in front of the waistband
 * - Baggy / wide-leg / full-puddle trousers break over the top of shoes
 * - Cropped / slim trousers & shorts show shoes cleanly in front
 */
export function resolveOutfitLayerOrder(
  equipped: Partial<Record<GarmentCategory, Garment>>,
  fitOverrides: Record<string, FitAdjust>
): GarmentCategory[] {
  const top = equipped.top;
  const bottom = equipped.bottom;
  const topIsTucked = top ? resolveGarmentFit(top, equipped, fitOverrides).tuck : false;
  const bottomFit = bottom ? resolveGarmentFit(bottom, equipped, fitOverrides) : null;
  const bottomDrapesOverShoes = Boolean(
    bottomFit &&
      !bottomFit.isShorts &&
      !bottomFit.isSkirt &&
      (bottomFit.silhouette === 'baggy' ||
        bottomFit.silhouette === 'wide-leg' ||
        bottomFit.lengthStyle === 'full-puddle')
  );

  const lowerOrder: GarmentCategory[] = bottomDrapesOverShoes
    ? ['footwear', 'bottom']
    : ['bottom', 'footwear'];

  if (topIsTucked) {
    // Tucked top renders behind the trouser waistband
    return ['top', ...lowerOrder, 'dress', 'outerwear', 'headwear', 'accessory'];
  }
  // Untucked top drapes over the trouser waistband
  return [...lowerOrder, 'top', 'dress', 'outerwear', 'headwear', 'accessory'];
}

export function describeSilhouetteForTryOn(
  garment: Garment,
  equipped: Partial<Record<GarmentCategory, Garment>>,
  fitOverrides: Record<string, FitAdjust>
): string {
  const fit = resolveGarmentFit(garment, equipped, fitOverrides);
  const name = `${garment.colorName ? `${garment.colorName} ` : ''}${garment.title}`;

  if (garment.category === 'bottom') {
    if (fit.silhouette === 'baggy' || fit.silhouette === 'wide-leg') {
      const hemRule =
        fit.lengthStyle === 'full-puddle'
          ? 'extra-long loose hem pooling/stacking naturally over the shoes'
          : 'full wide leg opening breaking naturally over the tops of the shoes';
      return `${name} (BOTTOM — ${fit.silhouette.toUpperCase()} silhouette: MUST preserve the full loose, baggy/wide-leg volume through the hips, thighs, knees, and hem with ${hemRule}; do NOT slim, taper, or tailor the legs)`;
    }
    if (fit.silhouette === 'relaxed') {
      return `${name} (BOTTOM — RELAXED straight fit: maintain comfortable easy room through the thigh and leg without turning skinny)`;
    }
    if (fit.isShorts) {
      return `${name} (BOTTOM — SHORTS: preserve exact short length and leg opening width)`;
    }
    return `${name} (BOTTOM — ${fit.silhouette.toUpperCase()} fit: preserve exact leg width, rise, and hem break)`;
  }

  if (garment.category === 'outerwear') {
    const wearOpen = Boolean(equipped.top);
    const layerCue = wearOpen ? 'worn open/layered cleanly over the inner top' : 'worn closed/naturally draped';
    if (fit.silhouette === 'oversized' || fit.silhouette === 'baggy') {
      return `${name} (OUTERWEAR — OVERSIZED/BOXY silhouette: ${layerCue}, preserving generous dropped shoulders, roomy sleeves, and loose boxy body volume; do NOT cinch or slim)`;
    }
    if (fit.silhouette === 'cropped') {
      return `${name} (OUTERWEAR — CROPPED silhouette: ${layerCue}, ending cleanly at or just above the waist)`;
    }
    return `${name} (OUTERWEAR — ${fit.silhouette.toUpperCase()} silhouette: ${layerCue}, preserving exact shoulder structure and coat length)`;
  }

  if (garment.category === 'top') {
    const tuckCue = fit.tuck
      ? 'worn neatly TUCKED into the trouser/skirt waistband'
      : 'worn UNTUCKED draping naturally over the waistband';
    if (fit.silhouette === 'oversized' || fit.silhouette === 'baggy') {
      return `${name} (TOP — OVERSIZED/LOOSE silhouette: ${tuckCue}, preserving boxy body width and relaxed dropped sleeves; do NOT tighten to the torso)`;
    }
    if (fit.silhouette === 'cropped') {
      return `${name} (TOP — CROPPED silhouette: ending cleanly near the waist, preserving original crop proportion)`;
    }
    return `${name} (TOP — ${fit.silhouette.toUpperCase()} silhouette: ${tuckCue}, preserving exact drape and sleeve volume)`;
  }

  return `${name} (${garment.category.toUpperCase()} — preserve exact original shape, volume, and proportions)`;
}

export function buildOutfitTryOnInstructions(
  activeGarments: Garment[],
  equipped: Partial<Record<GarmentCategory, Garment>>,
  fitOverrides: Record<string, FitAdjust>
): string {
  const lines = activeGarments.map((g, i) => `${i + 1}. ${describeSilhouetteForTryOn(g, equipped, fitOverrides)}`);
  return lines.join('\n');
}

const COMBO_SLOT_ORDER: GarmentCategory[] = [
  'outerwear',
  'dress',
  'top',
  'bottom',
  'footwear',
  'headwear',
  'accessory',
];

/**
 * Deterministic cache key for an outfit combo (model + equipped garments + silhouette/tuck fit).
 * Enables instant realistic try-on previews whenever the user revisits an already-rendered combo.
 */
export function buildOutfitComboKey(
  modelId: string,
  modelPhotoUrl: string,
  equipped: Partial<Record<GarmentCategory, Garment>>,
  fitOverrides: Record<string, FitAdjust>
): string {
  const activeSlots: string[] = [];
  for (const cat of COMBO_SLOT_ORDER) {
    const g = equipped[cat];
    if (!g) continue;
    const resolved = resolveGarmentFit(g, equipped, fitOverrides);
    activeSlots.push(`${cat}:${g.id}:${resolved.silhouette}:${resolved.tuck ? 't' : 'u'}`);
  }
  if (!activeSlots.length) return '';
  // Short deterministic tag for custom user photo revisions
  const photoSig = modelPhotoUrl ? `${modelPhotoUrl.length}_${modelPhotoUrl.slice(-16)}` : 'std';
  return `${modelId}|${photoSig}::${activeSlots.join('|')}`;
}
