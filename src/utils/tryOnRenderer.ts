import type { BackdropMode, FitAdjust, Garment, GarmentCategory, UserModel } from '../types';

const imageCache = new Map<string, HTMLImageElement>();

function loadImg(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const trimCache = new Map<string, { x: number; y: number; w: number; h: number }>();

function getTrimBounds(img: HTMLImageElement): { x: number; y: number; w: number; h: number } {
  const key = img.currentSrc || img.src;
  const cached = trimCache.get(key);
  if (cached) return cached;
  const full = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  if (!img.naturalWidth || !img.naturalHeight) return full;

  try {
    const pw = 96;
    const ph = Math.max(24, Math.round((img.naturalHeight / img.naturalWidth) * pw));
    const probe = document.createElement('canvas');
    probe.width = pw;
    probe.height = ph;
    const pctx = probe.getContext('2d');
    if (!pctx) return full;
    pctx.drawImage(img, 0, 0, pw, ph);
    const { data } = pctx.getImageData(0, 0, pw, ph);
    let minX = pw;
    let maxX = -1;
    let minY = ph;
    let maxY = -1;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        if (data[(y * pw + x) * 4 + 3] > 32) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX > minX && maxY > minY) {
      const sx = img.naturalWidth / pw;
      const sy = img.naturalHeight / ph;
      const trimmed = {
        x: Math.max(0, Math.floor(minX * sx)),
        y: Math.max(0, Math.floor(minY * sy)),
        w: Math.min(img.naturalWidth, Math.ceil((maxX - minX + 1) * sx)),
        h: Math.min(img.naturalHeight, Math.ceil((maxY - minY + 1) * sy)),
      };
      trimCache.set(key, trimmed);
      return trimmed;
    }
  } catch {
    // Fallback to full image if CORS prevents pixel read
  }
  trimCache.set(key, full);
  return full;
}

// Compute exact draw box for each trimmed garment cutout anchored to measured model landmarks
function computeSlotBox(
  garment: Garment,
  trim: { x: number; y: number; w: number; h: number },
  model: UserModel,
  W: number,
  H: number,
  fit: FitAdjust,
  hasOuterwear = false
) {
  const lm = model.landmarks;
  const cx = lm.centerX * W + (fit.offsetX || 0) * W;
  const sw = lm.shoulderWidthRatio * W;
  const scale = fit.scale || 1;
  const title = (garment.title || '').toLowerCase();
  const aspect = trim.h / Math.max(1, trim.w);
  const torsoH = (lm.waistY - lm.shoulderY) * H;
  const legsH = (lm.ankleY - lm.waistY) * H;

  const isLongCoat = garment.category === 'outerwear' && /trench|long|overcoat|maxi|duster/.test(title);
  const isBlazer = garment.category === 'outerwear' && /blazer/.test(title);
  const isSkirt = garment.category === 'bottom' && /skirt/.test(title);
  const isShortCap = garment.category === 'headwear' && /cap/.test(title);

  let targetW = sw * 1.15;
  let targetH = torsoH * 1.15;
  let topY = lm.shoulderY * H;
  let drawXOffset = 0;

  switch (garment.category) {
    case 'headwear': {
      targetW = sw * (isShortCap ? 0.39 : 0.36) * scale;
      targetH = targetW * aspect;
      topY = lm.headTopY * H - targetH * (isShortCap ? 0.34 : 0.28) + (fit.offsetY || 0) * H;
      break;
    }
    case 'outerwear': {
      // Sized from trimmed opaque bounds so lapels hug neck and sleeves cover full arms/shoulders
      const wMult = isLongCoat ? 1.32 : isBlazer ? 1.34 : 1.38;
      targetW = sw * wMult * scale;
      const maxH = isLongCoat
        ? (lm.ankleY - lm.shoulderY) * H * 0.80
        : isBlazer
          ? torsoH * 1.54
          : torsoH * 1.26;
      targetH = Math.min(maxH * scale, targetW * aspect * 1.04);
      topY = lm.shoulderY * H - H * (isLongCoat ? 0.030 : 0.026) + (fit.offsetY || 0) * H;
      break;
    }
    case 'top': {
      // Keep under-layer neatly tucked inside outerwear sleeves when layered
      const layerScale = hasOuterwear ? 0.72 : 1.0;
      targetW = sw * 1.20 * layerScale * scale;
      targetH = Math.min(torsoH * (fit.tuck ? 1.16 : 1.28) * scale, targetW * aspect * 1.05);
      topY = lm.shoulderY * H - H * (hasOuterwear ? 0.012 : 0.024) + (fit.offsetY || 0) * H;
      break;
    }
    case 'dress': {
      targetW = sw * 1.18 * scale;
      targetH = (lm.ankleY - lm.shoulderY) * H * 0.82 * scale;
      topY = lm.shoulderY * H - H * 0.024 + (fit.offsetY || 0) * H;
      break;
    }
    case 'bottom': {
      // Sized from trimmed opaque width so trousers/denim cleanly cover base layer hips and legs
      targetW = sw * (isSkirt ? 0.92 : 0.85) * scale;
      targetH = legsH * (isSkirt ? 0.86 : 1.04) * scale;
      topY = lm.waistY * H - H * 0.022 + (fit.offsetY || 0) * H;
      break;
    }
    case 'footwear': {
      targetW = sw * 0.64 * scale;
      targetH = targetW * aspect;
      topY = lm.ankleY * H - targetH * 0.14 + (fit.offsetY || 0) * H;
      break;
    }
    case 'accessory': {
      targetW = sw * 0.56 * scale;
      targetH = targetW * aspect;
      topY = lm.waistY * H - targetH * 0.06 + (fit.offsetY || 0) * H;
      drawXOffset = sw * 0.78;
      break;
    }
  }

  return {
    x: cx - targetW / 2 + drawXOffset,
    y: topY,
    w: targetW,
    h: targetH,
    clipWaistY: garment.category === 'top' && fit.tuck ? lm.waistY * H + H * 0.012 : null,
  };
}

// Draw trimmed garment with subtle horizontal contour taper for natural body drape
function drawDrapedGarment(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  trim: { x: number; y: number; w: number; h: number },
  box: { x: number; y: number; w: number; h: number; clipWaistY: number | null },
  category: GarmentCategory,
  shadowAlpha = 0.14
) {
  ctx.save();
  if (box.clipWaistY !== null) {
    ctx.beginPath();
    ctx.rect(0, 0, ctx.canvas.width, box.clipWaistY);
    ctx.clip();
  }

  ctx.shadowColor = `rgba(17, 17, 17, ${shadowAlpha})`;
  ctx.shadowBlur = category === 'footwear' ? 14 : 16;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = category === 'footwear' ? 7 : 5;

  // Use subtle brightness harmonization for seamless editorial look
  ctx.filter = 'contrast(1.02) saturate(0.99)';

  if (category === 'outerwear' || category === 'top' || category === 'bottom') {
    const strips = 18;
    const srcH = trim.h / strips;
    const dstH = box.h / strips;
    for (let i = 0; i < strips; i++) {
      const t = i / (strips - 1);
      let taper = 1.0;
      if (category === 'top' || category === 'outerwear') {
        taper = 1.02 - Math.sin(t * Math.PI) * 0.025;
      } else if (category === 'bottom') {
        taper = 1.0 + t * 0.04;
      }
      const sw = box.w * taper;
      const sx = box.x + (box.w - sw) / 2;
      ctx.drawImage(
        img,
        trim.x,
        trim.y + i * srcH,
        trim.w,
        srcH + 0.5,
        sx,
        box.y + i * dstH,
        sw,
        dstH + 0.75
      );
    }
  } else {
    ctx.drawImage(img, trim.x, trim.y, trim.w, trim.h, box.x, box.y, box.w, box.h);
  }
  ctx.restore();
}

function sampleCornerColor(img: HTMLImageElement): string {
  try {
    const probe = document.createElement('canvas');
    probe.width = 4;
    probe.height = 4;
    const pctx = probe.getContext('2d');
    if (!pctx) return '#ECECE7';
    pctx.drawImage(img, 0, 0, 4, 4);
    const [r, g, b] = pctx.getImageData(0, 0, 1, 1).data;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum >= 200) return `rgb(${r}, ${g}, ${b})`;
  } catch {
    // CORS fallback
  }
  return '#ECECE7';
}

export async function renderTryOnScene(
  canvas: HTMLCanvasElement,
  model: UserModel,
  equipped: Partial<Record<GarmentCategory, Garment>>,
  fitOverrides: Record<string, FitAdjust>,
  backdrop: BackdropMode = 'pure-white'
) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const logicalW = 720;
  const logicalH = 960;
  if (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr) {
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const modelImg = await loadImg(model.photoUrl);
  const stageBg = backdrop === 'alabaster' ? '#F2EFE9' : '#EAECEB';

  // Seamless gallery backdrop matching stage surface
  ctx.fillStyle = stageBg;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Base model photo softly feathered into the studio stage (zero rectangular border)
  if (modelImg) {
    ctx.save();
    const mAspect = modelImg.naturalWidth / Math.max(1, modelImg.naturalHeight);
    const cAspect = logicalW / logicalH;
    let dw = logicalW;
    let dh = logicalH;
    let dx = 0;
    let dy = 0;
    if (mAspect > cAspect) {
      dw = logicalW;
      dh = dw / mAspect;
      dy = (logicalH - dh) / 2;
    } else {
      dh = logicalH;
      dw = dh * mAspect;
      dx = (logicalW - dw) / 2;
    }

    const feather = document.createElement('canvas');
    feather.width = logicalW;
    feather.height = logicalH;
    const fctx = feather.getContext('2d');
    if (fctx) {
      // Slightly harmonize bright studio photo edges into cool porcelain stage tone
      fctx.filter =
        backdrop === 'pure-white'
          ? 'brightness(0.99) contrast(1.02) saturate(0.97)'
          : 'brightness(1.01) contrast(1.01) sepia(0.03)';
      fctx.drawImage(modelImg, dx, dy, dw, dh);
      fctx.filter = 'none';

      // Soft horizontal & vertical edge feather masks (~7-10% per border)
      fctx.globalCompositeOperation = 'destination-in';
      const hGrad = fctx.createLinearGradient(dx, 0, dx + dw, 0);
      hGrad.addColorStop(0, 'rgba(0,0,0,0)');
      hGrad.addColorStop(0.11, 'rgba(0,0,0,1)');
      hGrad.addColorStop(0.89, 'rgba(0,0,0,1)');
      hGrad.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = hGrad;
      fctx.fillRect(0, 0, logicalW, logicalH);

      const vGrad = fctx.createLinearGradient(0, dy, 0, dy + dh);
      vGrad.addColorStop(0, 'rgba(0,0,0,0)');
      vGrad.addColorStop(0.07, 'rgba(0,0,0,1)');
      vGrad.addColorStop(0.92, 'rgba(0,0,0,1)');
      vGrad.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = vGrad;
      fctx.fillRect(0, 0, logicalW, logicalH);

      ctx.drawImage(feather, 0, 0, logicalW, logicalH);
    } else {
      ctx.drawImage(modelImg, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  // Subtle floor ground shadow beneath feet
  ctx.save();
  const floorGrad = ctx.createRadialGradient(
    model.landmarks.centerX * logicalW,
    model.landmarks.ankleY * logicalH + 42,
    18,
    model.landmarks.centerX * logicalW,
    model.landmarks.ankleY * logicalH + 42,
    175
  );
  floorGrad.addColorStop(0, 'rgba(17, 17, 17, 0.08)');
  floorGrad.addColorStop(1, 'rgba(17, 17, 17, 0)');
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.ellipse(
    model.landmarks.centerX * logicalW,
    model.landmarks.ankleY * logicalH + 42,
    175,
    22,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  // Physically accurate layering order
  const topGarment = equipped.top;
  const hasOuterwear = Boolean(equipped.outerwear);
  const topFit = topGarment ? fitOverrides[topGarment.id] || topGarment.fitAdjust : null;
  const isTopTucked = Boolean(topFit?.tuck && equipped.bottom);

  const orderedSlots: GarmentCategory[] = isTopTucked
    ? ['top', 'bottom', 'footwear', 'dress', 'outerwear', 'headwear', 'accessory']
    : ['bottom', 'footwear', 'top', 'dress', 'outerwear', 'headwear', 'accessory'];

  for (const slot of orderedSlots) {
    const garment = equipped[slot];
    if (!garment || !garment.cutoutUrl) continue;
    const img = await loadImg(garment.cutoutUrl);
    if (!img) continue;
    const fit = fitOverrides[garment.id] || garment.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: false };
    const trim = getTrimBounds(img);
    const box = computeSlotBox(garment, trim, model, logicalW, logicalH, fit, hasOuterwear);
    const shadow =
      slot === 'outerwear' ? 0.16 : slot === 'headwear' ? 0.14 : slot === 'footwear' ? 0.18 : 0.10;
    drawDrapedGarment(ctx, img, trim, box, slot, shadow);
  }
}

// Export high-resolution editorial Look Card PNG with outfit breakdown footer
export async function exportLookCard(
  sourceCanvas: HTMLCanvasElement,
  equippedList: Garment[],
  title = 'ATELIER Look Edit'
) {
  const cardW = 1080;
  const cardH = 1480;
  const out = document.createElement('canvas');
  out.width = cardW;
  out.height = cardH;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cardW, cardH);

  // Subtle top editorial masthead
  ctx.fillStyle = '#111111';
  ctx.font = '500 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('A T E L I E R', cardW / 2, 54);
  ctx.fillStyle = '#8E8B85';
  ctx.font = '400 13px monospace';
  ctx.fillText(title.toUpperCase(), cardW / 2, 78);

  // Render canvas portrait
  const stageH = 1120;
  const stageW = (stageH * 3) / 4;
  ctx.fillStyle = '#F7F6F3';
  ctx.fillRect((cardW - stageW) / 2, 102, stageW, stageH);
  ctx.drawImage(sourceCanvas, (cardW - stageW) / 2, 102, stageW, stageH);

  // Hairline divider + piece breakdown
  ctx.strokeStyle = '#E8E5DF';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(80, 1260);
  ctx.lineTo(cardW - 80, 1260);
  ctx.stroke();

  ctx.textAlign = 'left';
  const cols = Math.min(4, Math.max(1, equippedList.length));
  const colW = (cardW - 160) / cols;
  equippedList.slice(0, 4).forEach((g, idx) => {
    const x = 80 + idx * colW;
    ctx.fillStyle = '#8E8B85';
    ctx.font = '500 12px monospace';
    ctx.fillText((g.brand || g.category).toUpperCase().slice(0, 20), x, 1300);
    ctx.fillStyle = '#111111';
    ctx.font = '400 19px Georgia, serif';
    ctx.fillText(g.title.slice(0, 24), x, 1330);
    ctx.fillStyle = '#5C5A56';
    ctx.font = '400 13px sans-serif';
    ctx.fillText(g.priceUsd ? `$${g.priceUsd} · ${g.storeName}` : g.colorName, x, 1356);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8E8B85';
  ctx.font = '400 12px monospace';
  ctx.fillText('STYLED IN ATELIER VIRTUAL FITTING STUDIO', cardW / 2, 1435);

  const link = document.createElement('a');
  link.download = `atelier-look-${Date.now()}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
}
