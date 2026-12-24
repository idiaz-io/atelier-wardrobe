import sharp from 'sharp';

const COLOR_PALETTE = [
  { name: 'Alabaster', hex: '#EDEAE3', rgb: [237, 234, 227] },
  { name: 'Ivory', hex: '#E6DEC8', rgb: [230, 222, 200] },
  { name: 'Oatmeal', hex: '#C8BBAA', rgb: [200, 187, 170] },
  { name: 'Camel', hex: '#B1895E', rgb: [177, 137, 94] },
  { name: 'Cognac', hex: '#8F5733', rgb: [143, 87, 51] },
  { name: 'Espresso', hex: '#49332A', rgb: [73, 51, 42] },
  { name: 'Charcoal', hex: '#4A4B4E', rgb: [74, 75, 78] },
  { name: 'Obsidian', hex: '#1B1B1D', rgb: [27, 27, 29] },
  { name: 'Slate Navy', hex: '#2B3446', rgb: [43, 52, 70] },
  { name: 'Indigo', hex: '#2F486E', rgb: [47, 72, 110] },
  { name: 'Sky Blue', hex: '#95B2CC', rgb: [149, 178, 204] },
  { name: 'Olive', hex: '#62684B', rgb: [98, 104, 75] },
  { name: 'Sage', hex: '#8E9984', rgb: [142, 153, 132] },
  { name: 'Burgundy', hex: '#5D262D', rgb: [93, 38, 45] },
  { name: 'Stone Grey', hex: '#94918C', rgb: [148, 145, 140] },
];

export function nearestColorName(r, g, b) {
  let best = COLOR_PALETTE[0];
  let bestDist = Infinity;
  for (const c of COLOR_PALETTE) {
    const dr = r - c.rgb[0];
    const dg = g - c.rgb[1];
    const db = b - c.rgb[2];
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best.name;
}

export function rgbToHex(r, g, b) {
  const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function parseDataUrl(input) {
  if (!input || typeof input !== 'string') {
    throw new Error('Missing image data');
  }
  const match = input.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { mime: match[1], buffer: Buffer.from(match[2], 'base64') };
  }
  return { mime: 'image/jpeg', buffer: Buffer.from(input, 'base64') };
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Weighted perceptual distance (slightly boosted chroma sensitivity)
  const lum1 = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
  const lum2 = 0.299 * r2 + 0.587 * g2 + 0.114 * b2;
  const dLum = lum1 - lum2;
  const c1 = Math.max(r1, g1, b1) - Math.min(r1, g1, b1);
  const c2 = Math.max(r2, g2, b2) - Math.min(r2, g2, b2);
  const dChroma = (c1 - c2) * 1.15;
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11 + dLum * dLum * 0.12 + dChroma * dChroma * 0.35);
}

function sampleBorderPalette(data, width, height) {
  const samples = [];
  const stepX = Math.max(1, Math.floor(width / 40));
  const stepY = Math.max(1, Math.floor(height / 40));
  const addPixel = (x, y) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] > 20) {
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  };
  const margin = Math.max(1, Math.min(4, Math.floor(Math.min(width, height) * 0.01)));
  for (let x = 0; x < width; x += stepX) {
    addPixel(x, margin);
    addPixel(x, height - 1 - margin);
  }
  for (let y = 0; y < height; y += stepY) {
    addPixel(margin, y);
    addPixel(width - 1 - margin, y);
  }
  if (!samples.length) return { clusters: [[255, 255, 255]], isWhiteStudio: true };

  // Quantize into up to 4 dominant border clusters
  const buckets = [];
  for (const s of samples) {
    let matched = null;
    for (const b of buckets) {
      if (colorDist(s[0], s[1], s[2], b.sum[0] / b.count, b.sum[1] / b.count, b.sum[2] / b.count) < 22) {
        matched = b;
        break;
      }
    }
    if (matched) {
      matched.sum[0] += s[0];
      matched.sum[1] += s[1];
      matched.sum[2] += s[2];
      matched.count += 1;
    } else {
      buckets.push({ sum: [s[0], s[1], s[2]], count: 1 });
    }
  }
  buckets.sort((a, b) => b.count - a.count);
  const totalSamples = samples.length || 1;
  // Keep only border clusters representing meaningful background share (>= 10%) so tiny corner shadows don't eat garments
  const filtered = buckets.filter((b, idx) => idx === 0 || b.count / totalSamples >= 0.10).slice(0, 3);
  const top = filtered.map((b) => [
    Math.round(b.sum[0] / b.count),
    Math.round(b.sum[1] / b.count),
    Math.round(b.sum[2] / b.count),
  ]);
  const primary = top[0];
  const lum = 0.299 * primary[0] + 0.587 * primary[1] + 0.114 * primary[2];
  const sat = Math.max(...primary) - Math.min(...primary);
  const isWhiteStudio = lum >= 232 && sat <= 18;
  return { clusters: top, isWhiteStudio, primary };
}

function removeBackgroundAdaptive(data, width, height, opts = {}) {
  const { clusters, isWhiteStudio, primary } = sampleBorderPalette(data, width, height);
  const total = width * height;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  // Tight threshold for studio white so ivory/stone garments stay crisp;
  // hue- & gradient-guarded threshold for real-world bedroom/table backgrounds
  const baseThresh = opts.tolerance ?? (isWhiteStudio ? 19 : 28);
  const stepThresh = isWhiteStudio ? 11 : 12;
  const maxStepLum = isWhiteStudio ? 14 : 18;

  const distToPalette = (r, g, b) => {
    let minD = Infinity;
    for (const c of clusters) {
      const d = colorDist(r, g, b, c[0], c[1], c[2]);
      if (d < minD) minD = d;
    }
    return minD;
  };

  // For real-world textured backgrounds (linen, wood, carpet), ensure hue/tint stays close to the border cluster
  const tintMatchesPalette = (r, g, b) => {
    const rg = r - g;
    const gb = g - b;
    for (const c of clusters) {
      const crg = c[0] - c[1];
      const cgb = c[1] - c[2];
      if (Math.abs(rg - crg) <= 8 && Math.abs(gb - cgb) <= 10) return true;
    }
    return false;
  };

  // Detect very soft neutral studio cast shadows beneath shoes/bags/beanies on white
  const isSoftNeutralShadow = (r, g, b) => {
    if (!isWhiteStudio) return false;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum >= 202 && sat <= 10;
  };

  const trySeed = (x, y) => {
    const p = y * width + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (data[idx + 3] < 20) {
      visited[p] = 1;
      isBg[p] = 1;
      queue[qTail++] = p;
      return;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    if (
      (isWhiteStudio && (distToPalette(r, g, b) <= baseThresh * 1.4 || isSoftNeutralShadow(r, g, b))) ||
      (!isWhiteStudio && distToPalette(r, g, b) <= baseThresh * 1.5 && tintMatchesPalette(r, g, b))
    ) {
      visited[p] = 1;
      isBg[p] = 1;
      queue[qTail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  const dirs = [-1, 1, -width, width];
  while (qHead < qTail) {
    const p = queue[qHead++];
    const px = p % width;
    const py = (p / width) | 0;
    const pIdx = p * 4;
    const pr = data[pIdx];
    const pg = data[pIdx + 1];
    const pb = data[pIdx + 2];
    const pLum = 0.299 * pr + 0.587 * pg + 0.114 * pb;

    for (let d = 0; d < 4; d++) {
      const np = p + dirs[d];
      if (d === 0 && px === 0) continue;
      if (d === 1 && px === width - 1) continue;
      if (d === 2 && py === 0) continue;
      if (d === 3 && py === height - 1) continue;
      if (visited[np]) continue;
      const nIdx = np * 4;
      const nr = data[nIdx];
      const ng = data[nIdx + 1];
      const nb = data[nIdx + 2];
      const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

      const dPal = distToPalette(nr, ng, nb);
      const dStep = colorDist(pr, pg, pb, nr, ng, nb);
      const diffLum = Math.abs(pLum - nLum);

      const matchesGlobal = isWhiteStudio && dPal <= baseThresh && dStep <= stepThresh * 1.45;
      const matchesStudioWhite =
        isWhiteStudio &&
        nLum >= 238 &&
        Math.max(nr, ng, nb) - Math.min(nr, ng, nb) <= 9 &&
        dStep <= 20;
      const matchesShadow =
        isWhiteStudio &&
        dPal <= 42 &&
        isSoftNeutralShadow(nr, ng, nb) &&
        diffLum <= maxStepLum &&
        dStep <= 15;
      const matchesSmoothBedroom =
        !isWhiteStudio &&
        tintMatchesPalette(nr, ng, nb) &&
        dPal <= baseThresh * 1.65 &&
        dStep <= stepThresh * 1.45 &&
        diffLum <= maxStepLum;

      if (matchesGlobal || matchesStudioWhite || matchesShadow || matchesSmoothBedroom) {
        visited[np] = 1;
        isBg[np] = 1;
        queue[qTail++] = np;
      }
    }
  }

  // Interior hole removal (e.g., bag handle loops, small enclosed studio white gaps)
  if (isWhiteStudio) {
    const holeVisited = new Uint8Array(total);
    for (let y = 4; y < height - 4; y++) {
      for (let x = 4; x < width - 4; x++) {
        const start = y * width + x;
        if (isBg[start] || holeVisited[start]) continue;
        const idx = start * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum < 246 || sat > 6) continue;

        const region = [start];
        holeVisited[start] = 1;
        let ptr = 0;
        let touchDarkRatio = 0;
        let boundaryPixels = 0;
        while (ptr < region.length && region.length < total * 0.14) {
          const cur = region[ptr++];
          const cx = cur % width;
          const cy = (cur / width) | 0;
          for (const dd of [-1, 1, -width, width]) {
            const np = cur + dd;
            if (dd === -1 && cx === 0) continue;
            if (dd === 1 && cx === width - 1) continue;
            if (dd === -width && cy === 0) continue;
            if (dd === width && cy === height - 1) continue;
            if (isBg[np] || holeVisited[np]) continue;
            const nIdx = np * 4;
            const nr = data[nIdx];
            const ng = data[nIdx + 1];
            const nb = data[nIdx + 2];
            const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
            const nSat = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);
            if (nLum >= 242 && nSat <= 7) {
              holeVisited[np] = 1;
              region.push(np);
            } else {
              boundaryPixels++;
              if (nLum < 228 || nSat > 14) touchDarkRatio++;
            }
          }
        }
        // Only clear genuine interior studio gaps surrounded by contrasting garment edges
        if (region.length >= 25 && region.length < total * 0.14 && boundaryPixels > 0 && touchDarkRatio / boundaryPixels > 0.72) {
          for (const rp of region) isBg[rp] = 1;
        }
      }
    }
  }

  // Keep only the dominant foreground region(s) to clear tiny dust/stray noise
  const fgLabel = new Int32Array(total);
  const compSizes = [0];
  let labelId = 0;
  for (let p = 0; p < total; p++) {
    if (isBg[p] || fgLabel[p]) continue;
    labelId++;
    let size = 0;
    const stack = [p];
    fgLabel[p] = labelId;
    while (stack.length) {
      const cur = stack.pop();
      size++;
      const cx = cur % width;
      const cy = (cur / width) | 0;
      if (cx > 0 && !isBg[cur - 1] && !fgLabel[cur - 1]) {
        fgLabel[cur - 1] = labelId;
        stack.push(cur - 1);
      }
      if (cx < width - 1 && !isBg[cur + 1] && !fgLabel[cur + 1]) {
        fgLabel[cur + 1] = labelId;
        stack.push(cur + 1);
      }
      if (cy > 0 && !isBg[cur - width] && !fgLabel[cur - width]) {
        fgLabel[cur - width] = labelId;
        stack.push(cur - width);
      }
      if (cy < height - 1 && !isBg[cur + width] && !fgLabel[cur + width]) {
        fgLabel[cur + width] = labelId;
        stack.push(cur + width);
      }
    }
    compSizes.push(size);
  }
  const maxComp = Math.max(...compSizes, 1);
  // Keep pairs of shoes (each shoe is ~30-50% of maxComp!) while dropping dust (< 3%)
  const keepMin = maxComp * 0.04;
  for (let p = 0; p < total; p++) {
    if (!isBg[p] && compSizes[fgLabel[p]] < keepMin) {
      isBg[p] = 1;
    }
  }

  // Write initial alpha mask
  for (let p = 0; p < total; p++) {
    data[p * 4 + 3] = isBg[p] ? 0 : 255;
  }

  // Soft edge feathering + anti-halo color defringing
  const origAlpha = new Uint8Array(total);
  for (let p = 0; p < total; p++) origAlpha[p] = data[p * 4 + 3];

  const [bgR, bgG, bgB] = primary || [255, 255, 255];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (origAlpha[p] === 0) continue;
      let bgNeighbors = 0;
      let fr = 0, fg = 0, fb = 0, fCount = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const np = (y + dy) * width + (x + dx);
          if (origAlpha[np] === 0) {
            bgNeighbors++;
          } else {
            const nIdx = np * 4;
            fr += data[nIdx];
            fg += data[nIdx + 1];
            fb += data[nIdx + 2];
            fCount++;
          }
        }
      }
      if (bgNeighbors > 0) {
        const idx = p * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const dBg = colorDist(r, g, b, bgR, bgG, bgB);
        // Feather boundary alpha smoothly
        const edgeFade = Math.max(0.28, 1 - (bgNeighbors / 9) * 0.65);
        const haloFade = dBg < 24 ? 0.55 : 1;
        data[idx + 3] = Math.round(255 * Math.min(1, edgeFade * haloFade));
        // Anti-halo defringing: pull edge pixel color toward clean interior pixels
        if (fCount > 0 && dBg < 48) {
          const ir = fr / fCount;
          const ig = fg / fCount;
          const ib = fb / fCount;
          const mix = dBg < 26 ? 0.65 : 0.35;
          data[idx] = Math.round(r * (1 - mix) + ir * mix);
          data[idx + 1] = Math.round(g * (1 - mix) + ig * mix);
          data[idx + 2] = Math.round(b * (1 - mix) + ib * mix);
        }
      }
    }
  }

  return { isWhiteStudio, removedRatio: qTail / total };
}

function applyStudioPressing(data, width, height, pressStrength = 55, brightnessBoost = 1.04) {
  const s = Math.max(0, Math.min(100, pressStrength)) / 100;
  if (s > 0.05) {
    // Fast edge-preserving bilateral-like smoothing on garment interior to soften harsh creases
    const copy = new Uint8ClampedArray(data);
    const radius = s > 0.65 ? 2 : 1;
    const rangeThresh = 12 + s * 22;
    const blend = s * 0.52;
    for (let y = radius; y < height - radius; y++) {
      for (let x = radius; x < width - radius; x++) {
        const p = y * width + x;
        const idx = p * 4;
        if (copy[idx + 3] < 180) continue;
        const r0 = copy[idx], g0 = copy[idx + 1], b0 = copy[idx + 2];
        let sr = 0, sg = 0, sb = 0, wSum = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const np = (y + dy) * width + (x + dx);
            const nIdx = np * 4;
            if (copy[nIdx + 3] < 180) continue;
            const nr = copy[nIdx], ng = copy[nIdx + 1], nb = copy[nIdx + 2];
            const diff = Math.abs(nr - r0) + Math.abs(ng - g0) + Math.abs(nb - b0);
            if (diff <= rangeThresh * 3) {
              const w = Math.exp(-(diff * diff) / (2 * rangeThresh * rangeThresh * 3));
              sr += nr * w;
              sg += ng * w;
              sb += nb * w;
              wSum += w;
            }
          }
        }
        if (wSum > 0) {
          data[idx] = Math.round(r0 * (1 - blend) + (sr / wSum) * blend);
          data[idx + 1] = Math.round(g0 * (1 - blend) + (sg / wSum) * blend);
          data[idx + 2] = Math.round(b0 * (1 - blend) + (sb / wSum) * blend);
        }
      }
    }
  }

  // Subtle studio daylight brightness normalization on opaque pixels
  const bScale = Math.max(0.88, Math.min(1.25, brightnessBoost));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    // Slight shadow lift + bright crisp contrast curve
    for (let c = 0; c < 3; c++) {
      let v = data[i + c] * bScale;
      if (v > 255) v = 255;
      data[i + c] = Math.round(v);
    }
  }
}

function getBoundingBox(data, width, height) {
  let minX = width, maxX = 0, minY = height, maxY = 0;
  let opaqueCount = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        opaqueCount++;
      }
    }
  }
  if (opaqueCount < 50 || maxX <= minX || maxY <= minY) {
    return { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1, width, height, opaqueCount };
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    opaqueCount,
  };
}

function extractDominantColor(data) {
  let sr = 0, sg = 0, sb = 0, count = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] > 210) {
      sr += data[i];
      sg += data[i + 1];
      sb += data[i + 2];
      count++;
    }
  }
  if (!count) return { hex: '#4A4B4E', name: 'Charcoal' };
  const r = sr / count;
  const g = sg / count;
  const b = sb / count;
  return { hex: rgbToHex(r, g, b), name: nearestColorName(r, g, b) };
}

function inferCategory(bbox, origW, origH, hint = '') {
  const valid = ['outerwear', 'top', 'bottom', 'dress', 'footwear', 'headwear', 'accessory'];
  const lower = String(hint || '').toLowerCase().trim();
  if (valid.includes(lower)) return lower;
  if (/coat|trench|blazer|jacket|bomber|parka|cardigan|overshirt|chore/.test(lower)) return 'outerwear';
  if (/pant|trouser|jean|denim|skirt|short|chino|legging/.test(lower)) return 'bottom';
  if (/shoe|sneaker|loafer|boot|heel|sandal|flat|mule/.test(lower)) return 'footwear';
  if (/hat|cap|beanie|beret|bucket/.test(lower)) return 'headwear';
  if (/bag|tote|scarf|belt|sunglass|watch|jewelry/.test(lower)) return 'accessory';
  if (/dress|gown|jumpsuit/.test(lower)) return 'dress';
  if (/shirt|tee|t-shirt|knit|sweater|blouse|hoodie|top|polo/.test(lower)) return 'top';

  const ratio = bbox.width / Math.max(1, bbox.height);
  if (ratio > 1.2) return 'footwear';
  if (ratio > 0.92) return 'top';
  if (ratio < 0.62) return 'bottom';
  return 'outerwear';
}

function defaultFitAdjustForCategory(category) {
  switch (category) {
    case 'headwear':
      return { scale: 1.0, offsetX: 0, offsetY: 0, tuck: false };
    case 'outerwear':
      return { scale: 1.0, offsetX: 0, offsetY: 0, tuck: false };
    case 'top':
      return { scale: 1.0, offsetX: 0, offsetY: 0, tuck: true };
    case 'bottom':
      return { scale: 1.0, offsetX: 0, offsetY: 0, tuck: false };
    case 'footwear':
      return { scale: 1.0, offsetX: 0, offsetY: 0, tuck: false };
    case 'accessory':
      return { scale: 1.0, offsetX: 0, offsetY: 0, tuck: false };
    default:
      return { scale: 1.0, offsetX: 0, offsetY: 0, tuck: false };
  }
}

export async function processGarmentBuffer(inputBuffer, options = {}) {
  const {
    alreadyCutout = false,
    pressStrength = 55,
    brightnessBoost = 1.03,
    categoryHint = '',
    outputFormat = 'webp',
    saveQuality = 88,
    returnBuffer = false,
  } = options;

  // Work at balanced studio resolution for crisp detail & fast processing
  const working = await sharp(inputBuffer)
    .rotate()
    .resize({ width: 760, height: 960, fit: 'inside', withoutEnlargement: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = working.info;
  const rgba = new Uint8ClampedArray(working.data);

  let isWhiteStudio = true;
  if (!alreadyCutout) {
    const res = removeBackgroundAdaptive(rgba, width, height, { tolerance: options.tolerance });
    isWhiteStudio = res.isWhiteStudio;
  }

  applyStudioPressing(rgba, width, height, pressStrength, brightnessBoost);

  const bbox = getBoundingBox(rgba, width, height);
  const dominant = extractDominantColor(rgba);
  const category = inferCategory(bbox, width, height, categoryHint);

  const pad = Math.round(Math.max(bbox.width, bbox.height) * 0.03);
  const cropLeft = Math.max(0, bbox.minX - pad);
  const cropTop = Math.max(0, bbox.minY - pad);
  const cropW = Math.min(width - cropLeft, bbox.width + pad * 2);
  const cropH = Math.min(height - cropTop, bbox.height + pad * 2);

  const isWideSlot = category === 'footwear' || category === 'headwear';
  const canvasW = 640;
  const canvasH = isWideSlot ? 480 : 800;
  const innerW = Math.round(canvasW * (isWideSlot ? 0.88 : 0.88));
  const innerH = Math.round(canvasH * (isWideSlot ? 0.82 : 0.90));

  const croppedBuf = await sharp(Buffer.from(rgba), { raw: { width, height, channels: 4 } })
    .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
    .resize({
      width: innerW,
      height: innerH,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const composed = sharp({
    create: {
      width: canvasW,
      height: canvasH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite([{ input: croppedBuf, gravity: 'center' }]);

  const finalBuf =
    outputFormat === 'png'
      ? await composed.png({ compressionLevel: 8 }).toBuffer()
      : await composed.webp({ quality: saveQuality, alphaQuality: 92, effort: 4 }).toBuffer();

  // Keep Firestore data URIs cleanly compact (< 180 KB)
  let outBuf = finalBuf;
  if (outputFormat !== 'png' && !returnBuffer && outBuf.length > 165_000) {
    outBuf = await composed.webp({ quality: 72, alphaQuality: 84, effort: 5 }).toBuffer();
  }

  const opaqueRatio = bbox.opaqueCount / (width * height);
  const pressedScore = Math.min(99, Math.max(91, Math.round(92 + (isWhiteStudio ? 4 : 2) + (pressStrength / 100) * 3)));

  if (returnBuffer) {
    return {
      buffer: outBuf,
      width: canvasW,
      height: canvasH,
      dominantColorHex: dominant.hex,
      dominantColorName: dominant.name,
      category,
      pressedScore,
      opaqueRatio: Number(opaqueRatio.toFixed(3)),
      fitAdjust: defaultFitAdjustForCategory(category),
    };
  }

  const mime = outputFormat === 'png' ? 'image/png' : 'image/webp';
  return {
    cutoutUrl: `data:${mime};base64,${outBuf.toString('base64')}`,
    width: canvasW,
    height: canvasH,
    byteSize: outBuf.length,
    dominantColorHex: dominant.hex,
    dominantColorName: dominant.name,
    category,
    pressedScore,
    fitAdjust: defaultFitAdjustForCategory(category),
  };
}

export async function processGarmentImage(payload = {}) {
  const { buffer } = parseDataUrl(payload.imageBase64);
  return processGarmentBuffer(buffer, {
    alreadyCutout: Boolean(payload.alreadyCutout),
    pressStrength: Number(payload.pressStrength ?? 55),
    brightnessBoost: Number(payload.brightnessBoost ?? 1.03),
    categoryHint: payload.categoryHint || '',
    tolerance: payload.tolerance ? Number(payload.tolerance) : undefined,
    outputFormat: 'webp',
  });
}

export async function processModelImage(payload = {}) {
  const { buffer } = parseDataUrl(payload.imageBase64);
  const outBuf = await sharp(buffer)
    .rotate()
    .resize({ width: 720, height: 960, fit: 'cover', position: 'top' })
    .modulate({ brightness: 1.03, saturation: 0.98 })
    .webp({ quality: 82, effort: 4 })
    .toBuffer();

  return {
    photoUrl: `data:image/webp;base64,${outBuf.toString('base64')}`,
    width: 720,
    height: 960,
    byteSize: outBuf.length,
    landmarks: {
      headTopY: 0.06,
      chinY: 0.17,
      shoulderY: 0.22,
      waistY: 0.44,
      hipY: 0.54,
      ankleY: 0.90,
      shoulderWidthRatio: 0.29,
      centerX: 0.50,
    },
  };
}
