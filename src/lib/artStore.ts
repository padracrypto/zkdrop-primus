import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BlobNotFoundError, head, put } from '@vercel/blob';
import type { ArtStorage } from '@/lib/art';

/**
 * Vercel Blob when configured, otherwise the local disk (dev and self-hosting).
 * Vercel's own filesystem is not durable, so without Blob there is no server storage there.
 */
export function artStorage(): ArtStorage {
  if (process.env.BLOB_READ_WRITE_TOKEN) return 'blob';
  return process.env.VERCEL ? 'none' : 'disk';
}

const blobPath = (drop: string) => `art/${drop.toLowerCase()}`;
const diskDir = () => path.join(process.cwd(), '.data', 'art');

export async function saveArt(drop: string, bytes: Uint8Array, contentType: string) {
  if (artStorage() === 'blob') {
    await put(blobPath(drop), Buffer.from(bytes), {
      access: 'public',
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 60,
    });
    return;
  }
  await mkdir(diskDir(), { recursive: true });
  const file = path.join(diskDir(), drop.toLowerCase());
  await writeFile(`${file}.tmp`, bytes);
  await rename(`${file}.tmp`, file); // readers never see a half-written image
}

/** Returns a public URL (Blob), the raw bytes (disk), or null if there is no artwork. */
export async function loadArt(drop: string): Promise<{ url: string } | { bytes: Buffer } | null> {
  const storage = artStorage();
  if (storage === 'none') return null;
  try {
    if (storage === 'blob') return { url: (await head(blobPath(drop))).url };
    return { bytes: await readFile(path.join(diskDir(), drop.toLowerCase())) };
  } catch (e) {
    if (e instanceof BlobNotFoundError || (e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}
