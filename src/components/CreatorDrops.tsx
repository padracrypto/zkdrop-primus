'use client';
import Link from 'next/link';
import type { Address } from 'viem';
import CopyAddress from '@/components/CopyAddress';
import CopyLink from '@/components/CopyLink';
import DropGrid from '@/components/DropGrid';
import { useDrops } from '@/components/useDrops';
import { useWallet } from '@/components/useWallet';

/** Every drop one address created, including those hidden from the public feed. */
export default function CreatorDrops({ creator }: { creator: Address }) {
  const { account } = useWallet();
  const { rows, error, missing, listingFailed, storage, isUnlisted, setListed } = useDrops(creator);
  const own = account?.toLowerCase() === creator.toLowerCase();

  return (
    <>
      <Link href="/" className="back">← All drops</Link>
      <p className="eyebrow">Creator</p>
      <div className="card-head">
        <h1>{own ? 'My drops' : 'Drops by this creator'}</h1>
        <CopyLink path={`/creator/${creator}`} label="Copy page link" />
      </div>
      <CopyAddress label="Address" address={creator} />
      <DropGrid
        rows={rows}
        error={error}
        missing={missing}
        listingFailed={listingFailed}
        empty={own ? 'You have not created any drops yet.' : 'This address has not created any drops.'}
        isUnlisted={isUnlisted}
        onListed={own && storage && storage !== 'none' ? setListed : undefined}
      />
    </>
  );
}
