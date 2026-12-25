import { NextResponse } from 'next/server';
import { isHex } from 'viem';
import { ART_MAX_BYTES, ART_SIGNATURE_TTL_MS, artMessage, sha256Hex, sniffImage } from '@/lib/art';
import { artStorage, saveArt } from '@/lib/artStore';
import { factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { clientIp, rateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (error: string, status = 400, headers?: HeadersInit) => NextResponse.json({ error }, { status, headers });

/** Lets the UI say up front whether uploads will be public. */
export function GET() {
  return NextResponse.json({ storage: artStorage() });
}

/** A just-mined drop can lag on a load-balanced RPC, so retry briefly. */
async function readDrop(id: bigint) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await publicClient.readContract({ address: factoryAddress!, abi: factoryAbi, functionName: 'getDrop', args: [id] });
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

/** Stores artwork for a drop. Only the drop's on-chain creator can sign for it. */
export async function POST(req: Request) {
  const retryAfter = rateLimit(`art:${clientIp(req.headers)}`);
  if (retryAfter) return fail('Too many requests', 429, { 'Retry-After': String(retryAfter) });
  if (artStorage() === 'none') return fail('Image hosting is not configured on the server.', 503);
  if (!factoryAddress) return fail('Factory is not configured', 503);
  if (Number(req.headers.get('content-length') ?? 0) > ART_MAX_BYTES + 10_000) return fail('Image too large', 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail('Invalid request');
  }
  const id = form.get('id');
  const signature = form.get('signature');
  const issuedAt = Number(form.get('issuedAt'));
  const image = form.get('image');
  if (typeof id !== 'string' || !/^\d{1,10}$/.test(id)) return fail('Invalid drop id');
  if (!isHex(signature)) return fail('Invalid signature');
  if (!(Math.abs(Date.now() - issuedAt) <= ART_SIGNATURE_TTL_MS)) return fail('Signature expired. Try again.');
  if (!(image instanceof Blob)) return fail('Missing image');
  if (image.size > ART_MAX_BYTES) return fail('Image too large', 413);

  const buffer = await image.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const contentType = sniffImage(bytes);
  if (!contentType) return fail('Only PNG, JPEG or WebP images are accepted');

  try {
    const { drop, creator } = await readDrop(BigInt(id));
    const signed = await publicClient.verifyMessage({
      address: creator,
      message: artMessage(drop, await sha256Hex(buffer), issuedAt),
      signature,
    });
    if (!signed) return fail('Only the drop creator can set its artwork', 403);
    await saveArt(drop, bytes, contentType);
    return NextResponse.json({ ok: true });
  } catch {
    return fail('Could not save the artwork. Try again.', 500);
  }
}
