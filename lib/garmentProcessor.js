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

  // Detect intentional solid chroma-key backdrop (#FF00FF magenta or #00FF00 green)
  // used by Nano Banana so white/cream stripes & collars have 100% separation from backdrop
  const [pr, pg, pb] = primary;
  const isChromaMagenta = pr >= 165 && pb >= 155 && pg <= 110 && Math.min(pr, pb) - pg >= 75;
  const isChromaGreen = pg >= 165 && pr <= 110 && pb <= 110 && pg - Math.max(pr, pb) >= 75;
  const chromaMode = isChromaMagenta ? 'magenta' : isChromaGreen ? 'green' : null;

  return { clusters: top, isWhiteStudio, primary, chromaMode };
}

function chromaKeyScore(r, g, b, mode) {
  if (mode === 'magenta') {
    // High when R & B are strongly dominant over G and roughly balanced
    const minRB = Math.min(r, b);
    const balance = Math.abs(r - b);
    return minRB - g - balance * 0.45;
  }
  if (mode === 'green') {
    return g - Math.max(r, b);
  }
  return -255;
}

function removeBackgroundChromaKey(data, width, height, chromaMode) {
  const total = width * height;
  const isBg = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  // 1. Border-connected chroma-key flood-fill (safe for every white/light stripe because stripes have ~0 chroma score)
  const trySeed = (x, y) => {
    const p = y * width + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (data[idx + 3] < 20 || chromaKeyScore(data[idx], data[idx + 1], data[idx + 2], chromaMode) >= 34) {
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
    for (let d = 0; d < 4; d++) {
      const np = p + dirs[d];
      if (d === 0 && px === 0) continue;
      if (d === 1 && px === width - 1) continue;
      if (d === 2 && py === 0) continue;
      if (d === 3 && py === height - 1) continue;
      if (visited[np]) continue;
      const nIdx = np * 4;
      const score = chromaKeyScore(data[nIdx], data[nIdx + 1], data[nIdx + 2], chromaMode);
      if (score >= 28) {
        visited[np] = 1;
        isBg[np] = 1;
        queue[qTail++] = np;
      }
    }
  }

  // 2. Also remove enclosed pure chroma-key interior gaps (collar openings, sleeve loops, bag handles)
  // Stripes can NEVER trigger score >= 70 because white/grey/navy/cream fabrics have score <= 10
  for (let p = 0; p < total; p++) {
    if (isBg[p]) continue;
    const idx = p * 4;
    if (chromaKeyScore(data[idx], data[idx + 1], data[idx + 2], chromaMode) >= 72) {
      isBg[p] = 1;
    }
  }

  // 3. Drop tiny disconnected noise (< 4% of dominant foreground component)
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
  const keepMin = maxComp * 0.04;
  for (let p = 0; p < total; p++) {
    if (!isBg[p] && compSizes[fgLabel[p]] < keepMin) {
      isBg[p] = 1;
    }
  }

  // 4. Write alpha + VFX spill suppression along 2px edge fringe so zero magenta/green halo remains
  for (let p = 0; p < total; p++) {
    data[p * 4 + 3] = isBg[p] ? 0 : 255;
  }

  const origAlpha = new Uint8Array(total);
  for (let p = 0; p < total; p++) origAlpha[p] = data[p * 4 + 3];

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
            const nScore = chromaKeyScore(data[nIdx], data[nIdx + 1], data[nIdx + 2], chromaMode);
            if (nScore < 18) {
              fr += data[nIdx];
              fg += data[nIdx + 1];
              fb += data[nIdx + 2];
              fCount++;
            }
          }
        }
      }
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const score = chromaKeyScore(r, g, b, chromaMode);

      if (bgNeighbors > 0 || score > 12) {
        if (bgNeighbors > 0) {
          const edgeFade = Math.max(0.24, 1 - (bgNeighbors / 9) * 0.68);
          const chromaFade = score > 22 ? Math.max(0.15, 1 - (score - 18) / 36) : 1;
          data[idx + 3] = Math.round(255 * Math.min(1, edgeFade * chromaFade));
        }
        // Neutralize magenta or green chroma spill on boundary/fringe pixels
        if (chromaMode === 'magenta' && score > 8) {
          if (fCount > 0 && bgNeighbors > 0) {
            const mix = score > 20 ? 0.72 : 0.42;
            data[idx] = Math.round(r * (1 - mix) + (fr / fCount) * mix);
            data[idx + 1] = Math.round(g * (1 - mix) + (fg / fCount) * mix);
            data[idx + 2] = Math.round(b * (1 - mix) + (fb / fCount) * mix);
          } else {
            const cap = Math.min(255, Math.round(g + 8));
            if (data[idx] > cap && data[idx + 2] > cap) {
              data[idx] = Math.round(data[idx] * 0.35 + cap * 0.65);
              data[idx + 2] = Math.round(data[idx + 2] * 0.35 + cap * 0.65);
            }
          }
        } else if (chromaMode === 'green' && score > 8) {
          if (fCount > 0 && bgNeighbors > 0) {
            const mix = score > 20 ? 0.72 : 0.42;
            data[idx] = Math.round(r * (1 - mix) + (fr / fCount) * mix);
            data[idx + 1] = Math.round(g * (1 - mix) + (fg / fCount) * mix);
            data[idx + 2] = Math.round(b * (1 - mix) + (fb / fCount) * mix);
          } else {
            const avgRB = Math.round((r + b) / 2);
            if (data[idx + 1] > avgRB) {
              data[idx + 1] = Math.round(data[idx + 1] * 0.35 + avgRB * 0.65);
            }
          }
        }
      }
    }
  }

  return { isWhiteStudio: true, chromaMode, removedRatio: qTail / total };
}

function removeBackgroundAdaptive(data, width, height, opts = {}) {
  const { clusters, isWhiteStudio, primary, chromaMode } = sampleBorderPalette(data, width, height);
  if (chromaMode) {
    return removeBackgroundChromaKey(data, width, height, chromaMode);
  }
  const total = width * height;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  // Ultra-tight threshold for pure #FFFFFF studio backdrops so off-white / ivory / cream stripes
  // touching the sleeve or hem are NEVER eaten from the border;
  // hue- & gradient-guarded threshold for real-world bedroom/table backgrounds
  const baseThresh = opts.tolerance ?? (isWhiteStudio ? 10 : 26);
  const stepThresh = isWhiteStudio ? 6.5 : 11;
  const maxStepLum = isWhiteStudio ? 9 : 16;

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

  // Detect very soft neutral studio cast shadows ONLY beneath shoes/bags/beanies on white
  // (never on tops/outerwear/bottoms/dresses where off-white/grey stripes look identical to neutral shadows)
  const allowShadowStrip =
    isWhiteStudio &&
    !['top', 'outerwear', 'bottom', 'dress'].includes(String(opts.categoryHint || '').toLowerCase());
  const isSoftNeutralShadow = (r, g, b) => {
    if (!allowShadowStrip) return false;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum >= 228 && sat <= 4;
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

      const matchesGlobal = isWhiteStudio && dPal <= baseThresh && dStep <= stepThresh * 1.15;
      // Tight studio-white match (lum >= 250, sat <= 3, tiny step) so off-white / cream stripes
      // touching the sleeve, collar, or hem are NEVER chewed into from the edge
      const matchesStudioWhite =
        isWhiteStudio &&
        nLum >= 250 &&
        Math.max(nr, ng, nb) - Math.min(nr, ng, nb) <= 3 &&
        dStep <= 6;
      const matchesShadow =
        isWhiteStudio &&
        dPal <= 26 &&
        isSoftNeutralShadow(nr, ng, nb) &&
        diffLum <= maxStepLum &&
        dStep <= 6;
      const matchesSmoothBedroom =
        !isWhiteStudio &&
        tintMatchesPalette(nr, ng, nb) &&
        dPal <= baseThresh * 1.55 &&
        dStep <= stepThresh * 1.3 &&
        diffLum <= maxStepLum;

      if (matchesGlobal || matchesStudioWhite || matchesShadow || matchesSmoothBedroom) {
        visited[np] = 1;
        isBg[np] = 1;
        queue[qTail++] = np;
      }
    }
  }

  // Stripe-channel recovery guard: if border flood-fill leaked horizontally or vertically into
  // a light/white stripe sandwiched between darker garment bands, restore those foreground pixels.
  // Skip horizontal-sandwich on trousers so the open gap between pant legs stays 100% transparent.
  if (!opts.skipStripeGuard) {
    const isBottom = String(opts.categoryHint || '').toLowerCase() === 'bottom';
    const maxStripeSpan = Math.max(16, Math.round(Math.min(width, height) * 0.045));
    const restore = [];
    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        const p = y * width + x;
        if (!isBg[p]) continue;

        // Check vertical sandwich (horizontal stripe: garment above AND below within maxStripeSpan)
        let hasUp = false;
        for (let dy = 1; dy <= maxStripeSpan && y - dy >= 0; dy++) {
          if (!isBg[(y - dy) * width + x]) {
            hasUp = true;
            break;
          }
        }
        let hasDown = false;
        if (hasUp) {
          for (let dy = 1; dy <= maxStripeSpan && y + dy < height; dy++) {
            if (!isBg[(y + dy) * width + x]) {
              hasDown = true;
              break;
            }
          }
        }
        if (hasUp && hasDown) {
          restore.push(p);
          continue;
        }

        if (isBottom) continue;

        // Check horizontal sandwich (vertical pinstripe: garment left AND right within maxStripeSpan)
        let hasLeft = false;
        for (let dx = 1; dx <= maxStripeSpan && x - dx >= 0; dx++) {
          if (!isBg[y * width + (x - dx)]) {
            hasLeft = true;
            break;
          }
        }
        let hasRight = false;
        if (hasLeft) {
          for (let dx = 1; dx <= maxStripeSpan && x + dx < width; dx++) {
            if (!isBg[y * width + (x + dx)]) {
              hasRight = true;
              break;
            }
          }
        }
        if (hasLeft && hasRight) {
          restore.push(p);
        }
      }
    }
    for (const p of restore) isBg[p] = 0;
  }

  // Interior hole removal ONLY for bag handles / accessories / footwear loops —
  // NEVER run on striped shirts/tops/pants/outerwear, and reject elongated stripe-shaped regions
  const allowInteriorHoleClear =
    isWhiteStudio &&
    !['top', 'outerwear', 'bottom', 'dress'].includes(String(opts.categoryHint || '').toLowerCase());
  if (allowInteriorHoleClear) {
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
        if (lum < 252 || sat > 4) continue;

        const region = [start];
        holeVisited[start] = 1;
        let ptr = 0;
        let touchDarkRatio = 0;
        let boundaryPixels = 0;
        let rMinX = x, rMaxX = x, rMinY = y, rMaxY = y;
        while (ptr < region.length && region.length < total * 0.12) {
          const cur = region[ptr++];
          const cx = cur % width;
          const cy = (cur / width) | 0;
          if (cx < rMinX) rMinX = cx;
          if (cx > rMaxX) rMaxX = cx;
          if (cy < rMinY) rMinY = cy;
          if (cy > rMaxY) rMaxY = cy;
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
            if (nLum >= 250 && nSat <= 4) {
              holeVisited[np] = 1;
              region.push(np);
            } else {
              boundaryPixels++;
              if (nLum < 224 || nSat > 16) touchDarkRatio++;
            }
          }
        }
        const regW = Math.max(1, rMaxX - rMinX + 1);
        const regH = Math.max(1, rMaxY - rMinY + 1);
        const elongation = Math.max(regW, regH) / Math.min(regW, regH);
        // Only clear compact pure-white studio gaps (never long thin stripes!)
        if (
          elongation <= 2.4 &&
          region.length >= 25 &&
          region.length < total * 0.12 &&
          boundaryPixels > 0 &&
          touchDarkRatio / boundaryPixels > 0.78
        ) {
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
    const res = removeBackgroundAdaptive(rgba, width, height, {
      tolerance: options.tolerance,
      categoryHint,
    });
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

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

/**
 * Validates whether an uploaded photo is suitable for full-body virtual try-on
 * using real Sharp computer-vision heuristics: resolution/sharpness, vertical
 * framing, natural lighting exposure/contrast, and head-to-toe silhouette coverage.
 */
export async function validateModelImage(payload = {}) {
  const { buffer } = parseDataUrl(payload.imageBase64);
  const meta = await sharp(buffer).metadata();
  const swapped = Boolean(meta.orientation && meta.orientation >= 5 && meta.orientation <= 8);
  const origW = (swapped ? meta.height : meta.width) || 0;
  const origH = (swapped ? meta.width : meta.height) || 0;

  // 1. Resolution & sharpness (Laplacian variance on 180x240 grayscale)
  const gray = await sharp(buffer)
    .rotate()
    .resize({ width: 180, height: 240, fit: 'inside', withoutEnlargement: false })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const gw = gray.info.width;
  const gh = gray.info.height;
  const gd = gray.data;
  let lapSum = 0;
  let lapSq = 0;
  let lapCount = 0;
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const idx = y * gw + x;
      const lap = 4 * gd[idx] - gd[idx - 1] - gd[idx + 1] - gd[idx - gw] - gd[idx + gw];
      lapSum += lap;
      lapSq += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapCount ? lapSum / lapCount : 0;
  const lapVar = lapCount ? Math.max(0, lapSq / lapCount - lapMean * lapMean) : 0;
  const resolutionOk = origW >= 360 && origH >= 480 && lapVar >= 18;

  // 2. Vertical full-body framing (allow standard portrait and near-square full-body crops)
  const aspectRatio = origW > 0 ? origH / origW : 0;
  const framingOk = aspectRatio >= 0.85;

  // 3. Lighting & contrast
  let lumSum = 0;
  let lumSq = 0;
  const nGray = Math.max(1, gd.length);
  for (let i = 0; i < gd.length; i++) {
    lumSum += gd[i];
    lumSq += gd[i] * gd[i];
  }
  const meanLum = lumSum / nGray;
  const lumStd = Math.sqrt(Math.max(0, lumSq / nGray - meanLum * meanLum));
  const lightingOk = meanLum >= 58 && meanLum <= 246 && lumStd >= 14;

  // 4. Head-to-toe silhouette presence in central corridor
  const probe = await sharp(buffer)
    .rotate()
    .resize({ width: 120, height: 160, fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pw = probe.info.width;
  const ph = probe.info.height;
  const pd = probe.data;
  const { clusters } = sampleBorderPalette(pd, pw, ph);

  const distBg = (r, g, b) => {
    let minD = Infinity;
    for (const c of clusters) {
      const d = colorDist(r, g, b, c[0], c[1], c[2]);
      if (d < minD) minD = d;
    }
    return minD;
  };

  let totalFg = 0;
  let upperFg = 0, upperTot = 0;
  let midFg = 0, midTot = 0;
  let lowerFg = 0, lowerTot = 0;
  let minY = ph, maxY = 0, sumX = 0;
  let shoulderLeft = pw, shoulderRight = 0, shoulderHits = 0;

  for (let y = 0; y < ph; y++) {
    const yf = y / ph;
    for (let x = 0; x < pw; x++) {
      const xf = x / pw;
      const inCorridor = xf >= 0.22 && xf <= 0.78;
      const idx = (y * pw + x) * 4;
      const isFg = pd[idx + 3] > 20 && distBg(pd[idx], pd[idx + 1], pd[idx + 2]) > 24;
      if (isFg) {
        totalFg++;
        if (inCorridor) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          sumX += xf;
          if (yf >= 0.18 && yf <= 0.30) {
            if (x < shoulderLeft) shoulderLeft = x;
            if (x > shoulderRight) shoulderRight = x;
            shoulderHits++;
          }
        }
      }
      if (inCorridor) {
        if (yf >= 0.04 && yf < 0.28) {
          upperTot++;
          if (isFg) upperFg++;
        } else if (yf >= 0.28 && yf < 0.65) {
          midTot++;
          if (isFg) midFg++;
        } else if (yf >= 0.65 && yf <= 0.96) {
          lowerTot++;
          if (isFg) lowerFg++;
        }
      }
    }
  }

  const totalRatio = totalFg / Math.max(1, pw * ph);
  const upperRatio = upperFg / Math.max(1, upperTot);
  const midRatio = midFg / Math.max(1, midTot);
  const lowerRatio = lowerFg / Math.max(1, lowerTot);
  const silhouetteOk =
    upperRatio >= 0.03 &&
    midRatio >= 0.08 &&
    lowerRatio >= 0.04 &&
    totalRatio >= 0.07 &&
    totalRatio <= 0.86;

  // Estimate anatomical landmarks from detected silhouette span
  const topNorm = minY < maxY ? clamp(minY / ph, 0.03, 0.16) : 0.06;
  const botNorm = minY < maxY ? clamp(maxY / ph, 0.78, 0.96) : 0.91;
  const bodySpan = Math.max(0.55, botNorm - topNorm);
  const centerCount = Math.max(1, upperFg + midFg + lowerFg);
  const estCenterX = silhouetteOk ? clamp(sumX / centerCount, 0.42, 0.58) : 0.5;
  const estShoulderWidth =
    shoulderHits > 10 && shoulderRight > shoulderLeft
      ? clamp((shoulderRight - shoulderLeft) / pw, 0.24, 0.42)
      : 0.30;

  const landmarks = {
    headTopY: Number(topNorm.toFixed(3)),
    chinY: Number((topNorm + bodySpan * 0.13).toFixed(3)),
    shoulderY: Number((topNorm + bodySpan * 0.19).toFixed(3)),
    waistY: Number((topNorm + bodySpan * 0.44).toFixed(3)),
    hipY: Number((topNorm + bodySpan * 0.55).toFixed(3)),
    ankleY: Number((botNorm - bodySpan * 0.04).toFixed(3)),
    shoulderWidthRatio: Number(estShoulderWidth.toFixed(3)),
    centerX: Number(estCenterX.toFixed(3)),
  };

  const checks = [
    {
      id: 'resolution',
      label: 'Crisp resolution & sharpness',
      passed: resolutionOk,
      detail: resolutionOk
        ? `${origW}×${origH}px · sharp detail`
        : origW < 360 || origH < 480
          ? `Too small (${origW}×${origH}px). Use a clearer photo at least 360×480px.`
          : 'Photo looks slightly blurry. Hold steady or tap to refocus.',
    },
    {
      id: 'framing',
      label: 'Vertical full-body framing',
      passed: framingOk,
      detail: framingOk
        ? `Portrait ratio ${aspectRatio.toFixed(2)}:1`
        : `Looks horizontal (${aspectRatio.toFixed(2)}:1). Turn your phone upright and step back.`,
    },
    {
      id: 'lighting',
      label: 'Even natural lighting',
      passed: lightingOk,
      detail: lightingOk
        ? 'Balanced exposure & clear contrast'
        : meanLum < 58
          ? 'Too dark — face a window or brighten the room.'
          : meanLum > 246
            ? 'Overexposed or blank — avoid strong backlight.'
            : 'Low contrast — stand against a plain contrasting wall.',
    },
    {
      id: 'silhouette',
      label: 'Head-to-toe person silhouette',
      passed: silhouetteOk,
      detail: silhouetteOk
        ? 'Full figure centered from head to shoes'
        : totalRatio > 0.86
          ? 'Background looks busy or too close — step back against a plain wall.'
          : lowerRatio < 0.04
            ? 'Lower legs or shoes seem cropped — step back to include your full body.'
            : upperRatio < 0.03
              ? 'Head or shoulders appear missing — center yourself inside the frame.'
              : 'Could not detect a clear full-body figure — stand straight facing the camera.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const valid = passedCount === checks.length;
  const score = Math.round((passedCount / checks.length) * 100);

  let processed = null;
  if (valid || origW >= 240) {
    const outBuf = await sharp(buffer)
      .rotate()
      .resize({ width: 720, height: 960, fit: 'cover', position: 'top' })
      .modulate({ brightness: 1.03, saturation: 0.98 })
      .webp({ quality: 82, effort: 4 })
      .toBuffer();
    processed = {
      photoUrl: `data:image/webp;base64,${outBuf.toString('base64')}`,
      width: 720,
      height: 960,
      byteSize: outBuf.length,
      landmarks,
    };
  }

  return {
    valid,
    score,
    summary: valid
      ? 'Full-body photo verified — ready for virtual try-on.'
      : `${checks.length - passedCount} quick adjustment${checks.length - passedCount === 1 ? '' : 's'} recommended before saving.`,
    checks,
    processed,
  };
}

