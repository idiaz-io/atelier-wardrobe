import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { processGarmentBuffer } from '../lib/garmentProcessor.js';

const ARTIFACT_DIR =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/76ebc526-6359-4170-a03a-b3b5642c1c92';
const PUBLIC_ASSETS = path.join(process.cwd(), 'public', 'assets');
const STUDIO_DIR = path.join(PUBLIC_ASSETS, 'studio');
const CUTOUT_DIR = path.join(PUBLIC_ASSETS, 'cutouts');
const MODELS_DIR = path.join(PUBLIC_ASSETS, 'models');
const AVATARS_DIR = path.join(PUBLIC_ASSETS, 'avatars');
const EXT_ICONS_DIR = path.join(process.cwd(), 'extension', 'icons');

for (const d of [STUDIO_DIR, CUTOUT_DIR, MODELS_DIR, AVATARS_DIR, EXT_ICONS_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

function findLatestArtifact(prefix) {
  const files = fs.readdirSync(ARTIFACT_DIR).filter((f) => f.startsWith(`${prefix}_`) && /\.(jpg|jpeg|png|webp)$/i.test(f));
  if (!files.length) throw new Error(`Artifact not found for prefix: ${prefix}`);
  files.sort();
  return path.join(ARTIFACT_DIR, files[files.length - 1]);
}

const GARMENT_LIST = [
  { key: 'garment_trench', category: 'outerwear', press: 35, bright: 1.02 },
  { key: 'garment_blazer', category: 'outerwear', press: 35, bright: 1.02 },
  { key: 'garment_leather_jacket', category: 'outerwear', press: 25, bright: 1.03 },
  { key: 'garment_olive_chore', category: 'outerwear', press: 35, bright: 1.02 },
  { key: 'garment_knit', category: 'top', press: 25, bright: 1.0, tolerance: 13 },
  { key: 'garment_shirt', category: 'top', press: 35, bright: 1.01, tolerance: 16 },
  { key: 'garment_tee', category: 'top', press: 30, bright: 0.99, tolerance: 12 },
  { key: 'garment_trousers', category: 'bottom', press: 35, bright: 1.01, tolerance: 16 },
  { key: 'garment_denim', category: 'bottom', press: 30, bright: 1.02 },
  { key: 'garment_skirt', category: 'bottom', press: 25, bright: 1.04 },
  { key: 'garment_loafers', category: 'footwear', press: 20, bright: 1.05 },
  { key: 'garment_sneakers', category: 'footwear', press: 18, bright: 1.0, tolerance: 12 },
  { key: 'garment_cap', category: 'headwear', press: 25, bright: 1.03 },
  { key: 'garment_beanie', category: 'headwear', press: 22, bright: 1.0, tolerance: 15 },
  { key: 'garment_bag', category: 'accessory', press: 22, bright: 1.02 },
];

async function generateExtensionIcons() {
  for (const size of [16, 48, 128]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
      <rect width="128" height="128" rx="18" fill="#111111"/>
      <text x="64" y="88" font-family="Georgia, 'Times New Roman', serif" font-size="80" font-weight="400" text-anchor="middle" fill="#FFFFFF">A</text>
    </svg>`;
    await sharp(Buffer.from(svg)).png().toFile(path.join(EXT_ICONS_DIR, `icon${size}.png`));
  }
  console.log('✓ Generated Chrome extension icons (16, 48, 128)');
}

async function run() {
  // 1. Models
  for (const m of [
    { prefix: 'model_editorial_f', out: 'editorial_f.webp' },
    { prefix: 'model_editorial_m', out: 'editorial_m.webp' },
  ]) {
    const src = findLatestArtifact(m.prefix);
    await sharp(src)
      .resize({ width: 720, height: 960, fit: 'cover', position: 'top' })
      .webp({ quality: 88, effort: 5 })
      .toFile(path.join(MODELS_DIR, m.out));
    console.log(`✓ Prepared model ${m.out}`);
  }

  // 2. Creator avatars
  for (const a of ['elena', 'marcus', 'sora']) {
    const src = findLatestArtifact(`avatar_${a}`);
    await sharp(src)
      .resize({ width: 320, height: 320, fit: 'cover', position: 'attention' })
      .webp({ quality: 86 })
      .toFile(path.join(AVATARS_DIR, `${a}.webp`));
    console.log(`✓ Prepared avatar ${a}.webp`);
  }

  // 3. Sample messy/wrinkled garment photo (kept uncut for live AI Garment Presser demo)
  const rawSample = findLatestArtifact('sample_wrinkled_jacket');
  await sharp(rawSample)
    .resize({ width: 760, height: 1000, fit: 'inside' })
    .jpeg({ quality: 86 })
    .toFile(path.join(STUDIO_DIR, 'sample_wrinkled_jacket.jpg'));
  console.log('✓ Copied sample_wrinkled_jacket.jpg');

  // 4. Cut out & press all 15 starter studio garments
  for (const item of GARMENT_LIST) {
    const src = findLatestArtifact(item.key);
    const studioOut = path.join(STUDIO_DIR, `${item.key}.jpg`);
    await sharp(src).resize({ width: 760, height: 960, fit: 'inside' }).jpeg({ quality: 86 }).toFile(studioOut);

    const inputBuf = fs.readFileSync(src);
    const res = await processGarmentBuffer(inputBuf, {
      alreadyCutout: false,
      pressStrength: item.press,
      brightnessBoost: item.bright,
      categoryHint: item.category,
      tolerance: item.tolerance,
      outputFormat: 'webp',
      saveQuality: 90,
      returnBuffer: true,
    });

    const cutoutOut = path.join(CUTOUT_DIR, `${item.key}.webp`);
    fs.writeFileSync(cutoutOut, res.buffer);

    // Verify alpha corners & interior opacity
    const check = await sharp(res.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = check.info.width;
    const h = check.info.height;
    const corners = [
      check.data[3],
      check.data[(w - 1) * 4 + 3],
      check.data[(h - 1) * w * 4 + 3],
      check.data[((h - 1) * w + (w - 1)) * 4 + 3],
    ];
    const cornerMax = Math.max(...corners);
    console.log(
      `✓ Cutout ${item.key}.webp (${Math.round(res.buffer.length / 1024)} KB, ${res.dominantColorName} ${res.dominantColorHex}, opaque=${res.opaqueRatio}, cornerAlphaMax=${cornerMax})`
    );
    if (cornerMax > 5) {
      throw new Error(`Cutout ${item.key} failed transparent corner check (alpha=${cornerMax})`);
    }
  }

  await generateExtensionIcons();
  console.log('\nAll studio assets prepared & verified.');
}

run().catch((err) => {
  console.error('Asset prep failed:', err);
  process.exit(1);
});
