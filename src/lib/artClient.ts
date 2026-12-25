import { ART_MAX_BYTES, artMessage, sha256Hex } from '@/lib/art';
import { connectWallet } from '@/lib/chain';

const MAX_SOURCE_BYTES = 10_000_000;
const MIN_SIDE = 256;
const OUTPUT_SIDE = 1024;

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process this image.'))), type, quality),
  );

/** Validates, center-crops to a square and re-encodes, so what you preview is what gets published. */
export async function prepareArt(file: File): Promise<Blob> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Use a PNG, JPEG or WebP image.');
  if (file.size > MAX_SOURCE_BYTES) throw new Error('Image must be 10 MB or smaller.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This file is not a readable image.');
  });
  const side = Math.min(bitmap.width, bitmap.height);
  if (side < MIN_SIDE) throw new Error(`Image must be at least ${MIN_SIDE}×${MIN_SIDE} pixels.`);

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(side, OUTPUT_SIDE);
  canvas
    .getContext('2d')!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let out = await encode(canvas, 'image/webp', 0.9);
  if (out.size > ART_MAX_BYTES) out = await encode(canvas, 'image/jpeg', 0.85);
  if (out.size > ART_MAX_BYTES) throw new Error('Image is too detailed to compress. Try another one.');
  return out;
}

const localKey = (drop: string) => `zkdrop:art:${drop.toLowerCase()}`;

export function readLocalArt(drop: string) {
  try {
    return localStorage.getItem(localKey(drop));
  } catch {
    return null;
  }
}

/** Fallback when the server cannot take the image. Only this browser will see it. */
async function saveLocalArt(drop: string, image: Blob) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(image);
  });
  try {
    localStorage.setItem(localKey(drop), dataUrl);
    return true;
  } catch {
    return false; // storage full or blocked
  }
}

export type PublishResult = { saved: 'server' } | { saved: 'local' | 'none'; reason: string };

/** Asks the creator to sign, then uploads. Never throws: failures fall back to local storage. */
export async function publishArt(id: string, drop: string, image: Blob): Promise<PublishResult> {
  try {
    const { wallet, account } = await connectWallet();
    const issuedAt = Date.now();
    const signature = await wallet.signMessage({
      account,
      message: artMessage(drop, await sha256Hex(await image.arrayBuffer()), issuedAt),
    });
    const form = new FormData();
    form.set('id', id);
    form.set('issuedAt', String(issuedAt));
    form.set('signature', signature);
    form.set('image', image);
    const res = await fetch('/api/art', { method: 'POST', body: form });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `Upload failed (${res.status})`);
    try {
      localStorage.removeItem(localKey(drop));
    } catch {}
    return { saved: 'server' };
  } catch (e) {
    const x = e as { shortMessage?: string; message?: string };
    const reason = x.shortMessage ?? x.message ?? 'Upload failed';
    return { saved: (await saveLocalArt(drop, image)) ? 'local' : 'none', reason };
  }
}
