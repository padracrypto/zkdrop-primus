import { NextResponse } from 'next/server';
import { isAddress } from 'viem';
import { sniffImage } from '@/lib/art';
import { loadArt } from '@/lib/artStore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const missing = (status: number) => new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(_req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isAddress(address, { strict: false })) return missing(404);
  try {
    const art = await loadArt(address);
    if (!art) return missing(404);
    if ('url' in art) return NextResponse.redirect(art.url, 302);
    return new NextResponse(new Uint8Array(art.bytes), {
      headers: {
        'Content-Type': sniffImage(art.bytes) ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=60',
      },
    });
  } catch {
    return missing(502);
  }
}
