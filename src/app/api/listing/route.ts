import { NextResponse } from 'next/server';
import { isHex } from 'viem';
import { artStorage } from '@/lib/artStore';
import { factoryAddress, publicClient, readNewDrop } from '@/lib/chain';
import { LISTING_SIGNATURE_TTL_MS, listingMessage } from '@/lib/listing';
import { loadUnlisted, saveListing } from '@/lib/listingStore';
import { clientIp, rateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (error: string, status = 400, headers?: HeadersInit) => NextResponse.json({ error }, { status, headers });

/** `unlisted: null` means the preferences could not be read. */
export async function GET() {
  const unlisted = await loadUnlisted().catch(() => null);
  return NextResponse.json({ storage: artStorage(), unlisted }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Shows or hides a drop on the Drops feed. Only the drop's on-chain creator can sign for it. */
export async function POST(req: Request) {
  const retryAfter = rateLimit(`listing:${clientIp(req.headers)}`);
  if (retryAfter) return fail('Too many requests', 429, { 'Retry-After': String(retryAfter) });
  if (artStorage() === 'none') return fail('Listing preferences are not configured on the server.', 503);
  if (!factoryAddress) return fail('Factory is not configured', 503);

  const body = await req.json().catch(() => null);
  const { id, listed, issuedAt, signature } = body ?? {};
  if (typeof id !== 'string' || !/^\d{1,10}$/.test(id)) return fail('Invalid drop id');
  if (typeof listed !== 'boolean') return fail('Invalid listing value');
  if (!isHex(signature)) return fail('Invalid signature');
  if (typeof issuedAt !== 'number' || !(Math.abs(Date.now() - issuedAt) <= LISTING_SIGNATURE_TTL_MS)) {
    return fail('Signature expired. Try again.');
  }

  try {
    const { drop, creator } = await readNewDrop(BigInt(id));
    const signed = await publicClient.verifyMessage({ address: creator, message: listingMessage(drop, listed, issuedAt), signature });
    if (!signed) return fail('Only the drop creator can change its listing', 403);
    await saveListing(drop, listed);
    return NextResponse.json({ ok: true });
  } catch {
    return fail('Could not save the listing preference. Try again.', 500);
  }
}
