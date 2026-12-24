import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';

const MEDIA_DIR_NAME = 'atelier_media';

function extFromMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  return 'jpg';
}

export function mimeFromUri(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function getMediaDir(): Directory {
  const dir = new Directory(Paths.document, MEDIA_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

/**
 * Persists a `data:image/...;base64,...` URI to a local file in `Paths.document/atelier_media/`
 * on native platforms so AsyncStorage stays small and fast even with 100+ scanned items.
 * On web (or if already a file:// or https:// URI), returns the input unchanged.
 */
export async function persistDataUrlToFile(dataUrl: string, prefix: string): Promise<string> {
  if (!dataUrl || Platform.OS === 'web') return dataUrl;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return dataUrl;

  try {
    const mime = match[1] || 'image/webp';
    const b64 = match[2].replace(/\s+/g, '');
    const ext = extFromMime(mime);
    const dir = getMediaDir();
    const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'img';
    const filename = `${safePrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const file = new File(dir, filename);
    await file.write(b64, { encoding: 'base64' });
    return file.uri;
  } catch {
    // Graceful fallback to original dataUrl if filesystem write fails
    return dataUrl;
  }
}

export async function readLocalFileAsBase64(uri: string): Promise<{ mimeType: string; data: string } | null> {
  if (!uri || !uri.startsWith('file://') || Platform.OS === 'web') return null;
  try {
    const file = new File(uri);
    if (!file.exists) return null;
    const data = await file.base64();
    return { mimeType: mimeFromUri(uri), data };
  } catch {
    return null;
  }
}

export function deleteLocalMediaFile(uri?: string | null): void {
  if (!uri || Platform.OS === 'web' || !uri.startsWith('file://')) return;
  if (!uri.includes(`/${MEDIA_DIR_NAME}/`)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // ignore cleanup errors
  }
}

export async function writeTempShareImage(sourceUri: string, filenameBase = 'atelier-look'): Promise<string | null> {
  if (!sourceUri || Platform.OS === 'web') return null;
  if (sourceUri.startsWith('file://')) {
    return sourceUri;
  }
  const match = sourceUri.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    try {
      const ext = extFromMime(match[1] || 'image/png');
      const file = new File(Paths.cache, `${filenameBase}_${Date.now()}.${ext}`);
      await file.write(match[2].replace(/\s+/g, ''), { encoding: 'base64' });
      return file.uri;
    } catch {
      return null;
    }
  }
  if (/^https?:\/\//i.test(sourceUri)) {
    try {
      const dest = new File(Paths.cache, `${filenameBase}_${Date.now()}.jpg`);
      const downloaded = await File.downloadFileAsync(sourceUri, dest, { idempotent: true });
      return downloaded.uri;
    } catch {
      return null;
    }
  }
  return null;
}
