'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatEther, type Address, type Hex } from 'viem';
import Artwork from '@/components/Artwork';
import CopyLink from '@/components/CopyLink';
import { StatusBadge, Supply } from '@/components/DropSummary';
import { findTask } from '@/config/taskCatalog';
import { dropAbi, errorMessage, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { dropStatus, shortAddress } from '@/lib/drop';

type Row = {
  id: number;
  drop: Address;
  creator: Address;
  name: string;
  taskId: string;
  threshold: string;
  ruleHash: Hex;
  mintPrice: bigint;
  maxSupply: bigint;
  minted: bigint | null;
};
const PAGE = 20;

export default function Home() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!factoryAddress) return;
    const address = factoryAddress;
    (async () => {
      const count = Number(await publicClient.readContract({ address, abi: factoryAbi, functionName: 'dropCount' }));
      // Newest first. Drop creation is permissionless, so names and artwork are untrusted.
      const ids = Array.from({ length: Math.min(count, PAGE) }, (_, i) => count - 1 - i);
      setRows(
        await Promise.all(
          ids.map(async (id) => {
            const info = await publicClient.readContract({ address, abi: factoryAbi, functionName: 'getDrop', args: [BigInt(id)] });
            // A failed supply read should not hide the whole list.
            const minted = await publicClient
              .readContract({ address: info.drop, abi: dropAbi, functionName: 'totalSupply' })
              .catch(() => null);
            return { id, ...info, minted };
          }),
        ),
      );
    })().catch((e) => setError(errorMessage(e)));
  }, []);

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
        <span className="muted">Anyone can create a drop. Check the creator before paying.</span>
      </div>
      {!factoryAddress && <p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>}
      {error && <p className="notice notice-bad" role="alert">{error}</p>}
      {factoryAddress && !rows && !error && (
        <ul className="drops" aria-label="Loading drops">
          {[0, 1, 2].map((i) => <li key={i} className="drop-card skeleton" />)}
        </ul>
      )}
      {rows?.length === 0 && <p className="card muted">No drops yet. Be the first to launch one.</p>}
      <ul className="drops">
        {rows?.map((d) => {
          const name = d.name || `Drop #${d.id}`;
          return (
            <li key={d.id} className="drop-card">
              <Link href={`/drop/${d.id}`} className="drop-art" tabIndex={-1} aria-hidden>
                <Artwork address={d.drop} name={name} />
              </Link>
              <StatusBadge status={dropStatus(d)} />
              <div className="drop-body">
                <h3><Link href={`/drop/${d.id}`}>{name}</Link></h3>
                <div className="drop-meta">
                  <span>{findTask(d.taskId)?.label ?? 'Unknown task'}</span>
                  <span className="price">{formatEther(d.mintPrice)} BNB</span>
                </div>
                <Supply minted={d.minted} max={d.maxSupply} />
                <p className="muted small-text" title={d.creator}>
                  #{d.id} · by <span className="mono">{shortAddress(d.creator)}</span> ·{' '}
                  <a href={`https://bscscan.com/address/${d.drop}`} target="_blank" rel="noreferrer" title={d.drop}>
                    Contract ↗
                  </a>
                </p>
                <div className="drop-actions">
                  <Link href={`/drop/${d.id}`} className="button">Open</Link>
                  <CopyLink path={`/drop/${d.id}`} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
