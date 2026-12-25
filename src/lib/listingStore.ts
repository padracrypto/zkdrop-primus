import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { del, list, put } from '@vercel/blob';
import { artStorage } from '@/lib/artStore';

/**
 * One marker per *unlisted* drop, in the same store as artwork. No marker means public,
 * so drops made before this setting existed (or with no storage at all) stay in the feed.
 */
const PREFIX = 'unlisted/';
const CACHE_MS = 10_000;
const diskDir = () => path.join(process.cwd(), '.data', 'unlisted');

let cache: { drops: string[]; at: number } | null = null;

async function readMarkers(): Promise<string[]> {
  const storage = artStorage();
  if (storage === 'none') return [];
  if (storage === 'disk') {
    try {
      return await readdir(diskDir());
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
  }
  const drops: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: PREFIX, cursor });
    drops.push(...page.blobs.map((b) => b.pathname.slice(PREFIX.length)));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return drops;
}

/** Lowercase addresses of unlisted drops. Serves the last good answer if the store is down. */
export async function loadUnlisted(): Promise<string[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.drops;
  try {
    cache = { drops: await readMarkers(), at: Date.now() };
  } catch (e) {
    if (!cache) throw e;
  }
  return cache.drops;
}

export async function saveListing(drop: string, listed: boolean) {
  const key = drop.toLowerCase();
  if (artStorage() === 'blob') {
    if (listed) await del((await list({ prefix: PREFIX + key })).blobs.map((b) => b.url));
    else await put(PREFIX + key, '1', { access: 'public', addRandomSuffix: false, allowOverwrite: true });
  } else if (listed) {
    await rm(path.join(diskDir(), key), { force: true });
  } else {
    await mkdir(diskDir(), { recursive: true });
    await writeFile(path.join(diskDir(), key), '1');
  }
  cache = null;
}
