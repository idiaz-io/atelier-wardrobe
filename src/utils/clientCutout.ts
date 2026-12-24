// Resize uploaded photo on client to crisp base64 JPEG before network transfer
export async function fileToCompressedDataUrl(file: File | Blob, maxDim = 1000): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not decode selected image.'));
      i.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function urlToDataUrl(srcUrl: string): Promise<string> {
  const res = await fetch(srcUrl);
  const blob = await res.blob();
  return fileToCompressedDataUrl(blob, 1000);
}

// Attempt client-side @imgly neural cutout for messy real-world photos; gracefully fall back to server adaptive processor
export async function tryNeuralCutout(
  imageDataUrl: string,
  onProgress?: (msg: string) => void
): Promise<{ dataUrl: string; usedNeural: boolean }> {
  try {
    onProgress?.('Preparing studio segmentation…');
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Neural cutout timed out')), 14000)
    );
    const run = async () => {
      const mod = await import('@imgly/background-removal');
      const removeBg = mod.removeBackground;
      if (typeof removeBg !== 'function') throw new Error('Unavailable');
      const blob = await removeBg(imageDataUrl, {
        model: 'isnet_quint8',
        output: { format: 'image/png', quality: 0.9 },
      });
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(blob);
      });
    };
    const result = await Promise.race([run(), timeoutPromise]);
    return { dataUrl: result, usedNeural: true };
  } catch {
    onProgress?.('Applying precision studio edge extraction…');
    return { dataUrl: imageDataUrl, usedNeural: false };
  }
}
