import { createHash } from 'node:crypto';
import { loadBrochurePhotos } from './vehicle-brochure-images';

// At most one revision per known supplier photo path is held in memory.
// Share concurrent reads and retry temporary upstream failures after a minute.
const checks = new Map<string, { url: string; expires: number; result: Promise<string | null> }>();
export function stockPhotoDigest(url: string): Promise<string | null> {
  const path = url.split('?')[0];
  const current = checks.get(path);
  if (current?.url === url && current.expires > Date.now()) return current.result;
  const entry = { url, expires: Date.now() + 6 * 60 * 60_000, result: check() };
  checks.set(path, entry);
  async function check() {
    try {
      const [image] = await loadBrochurePhotos([{ url, caption: '' }], '', 3500);
      if (image.bytes) return createHash('sha256').update(image.bytes).digest('hex');
    } catch { /* A failed verification may be retried without exposing the old artwork. */ }
    entry.expires = Date.now() + 60_000;
    return null;
  }
  return entry.result;
}
