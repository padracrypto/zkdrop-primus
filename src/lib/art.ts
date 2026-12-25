/** Artwork rules shared by the browser and the server. */
export const ART_MAX_BYTES = 1_500_000;
export const ART_SIGNATURE_TTL_MS = 10 * 60_000;

export type ArtStorage = 'blob' | 'disk' | 'none';

/** What the drop creator signs to publish artwork. Binds the image bytes to one drop. */
export const artMessage = (drop: string, sha256: string, issuedAt: number) =>
  `zkDrop artwork\nChain: 56\nDrop: ${drop.toLowerCase()}\nImage SHA-256: ${sha256}\nIssued: ${issuedAt}`;

export async function sha256Hex(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Trusts the bytes, not the declared type. SVG is deliberately unsupported (it can run script). */
export function sniffImage(b: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  const at = (offset: number, sig: number[]) => sig.every((v, i) => b[offset + i] === v);
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  return null;
}
