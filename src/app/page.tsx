'use client';
import Link from 'next/link';
import { useState } from 'react';
import DropGrid from '@/components/DropGrid';
import { useDrops } from '@/components/useDrops';
import { useWallet } from '@/components/useWallet';

export default function Home() {
  const { account } = useWallet();
  const { rows, error, missing, listingFailed, storage, isUnlisted, setListed } = useDrops();
  const [tab, setTab] = useState<'all' | 'mine'>('all');
  const mine = tab === 'mine' && account !== null;

  // Drop creation is permissionless, so names and artwork are untrusted.
  const shown = rows?.filter((d) => (mine ? d.creator === account : !isUnlisted(d.drop))) ?? null;

  return (
    <>
      <section className="hero">
        <p className="eyebrow">BNB Smart Chain · zkTLS</p>
        <h1>NFT drops gated by what you can prove</h1>
        <p className="lead">Prove something about a web account, then claim your NFT.</p>
        <div className="actions">
          <Link href="/create" className="button">Launch a drop</Link>
          <Link href="/drop/demo" className="button ghost">Try the fallback demo</Link>
        </div>
      </section>

      <div className="section-head">
        <h2>Drops</h2>
        <span className="muted">Most claimed first. Anyone can create a drop, so check the creator before paying.</span>
      </div>
      {account && (
        <div className="tabs feed-tabs" role="tablist">
          <button role="tab" aria-selected={!mine} onClick={() => setTab('all')}>All drops</button>
          <button role="tab" aria-selected={mine} onClick={() => setTab('mine')}>My drops</button>
        </div>
      )}
      <DropGrid
        rows={shown}
        error={error}
        missing={missing}
        listingFailed={listingFailed}
        empty={mine ? 'You have not created any drops yet.' : 'No public drops yet. Be the first to launch one.'}
        isUnlisted={isUnlisted}
        onListed={mine && storage && storage !== 'none' ? setListed : undefined}
      />
    </>
  );
}
