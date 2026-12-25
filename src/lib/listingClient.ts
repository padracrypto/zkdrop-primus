import { connectWallet, errorMessage } from '@/lib/chain';
import { listingMessage } from '@/lib/listing';

export type ListingResult = { ok: true } | { ok: false; reason: string };

/** Asks the creator to sign, then saves. Never throws. */
export async function publishListing(id: string, drop: string, listed: boolean): Promise<ListingResult> {
  try {
    const { wallet, account } = await connectWallet();
    const issuedAt = Date.now();
    const signature = await wallet.signMessage({ account, message: listingMessage(drop, listed, issuedAt) });
    const res = await fetch('/api/listing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, listed, issuedAt, signature }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `Save failed (${res.status})`);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: errorMessage(e) };
  }
}
