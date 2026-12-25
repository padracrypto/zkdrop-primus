'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatEther, type Address, type Hex } from 'viem';
import CopyAddress from '@/components/CopyAddress';
import { StatusBadge, Supply } from '@/components/DropSummary';
import { findTask } from '@/config/taskCatalog';
import { dropAbi, errorMessage, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { dropStatus } from '@/lib/drop';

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
      // Newest first. Drop creation is permissionless, so names are untrusted.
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
        <h1>zkTLS-gated NFT drops</h1>
        <p className="muted">Prove something about a web account, then mint on BNB Smart Chain.</p>
        <div className="actions">
          <Link href="/create" className="button">Create drop</Link>
          <Link href="/drop/demo" className="button ghost">Try the fallback demo</Link>
        </div>
      </section>

      <div className="section-head">
        <h2>Drops</h2>
        <span className="muted">Anyone can create a drop. Check the creator before paying.</span>
      </div>
      {!factoryAddress && <p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>}
      {error && <p className="notice notice-bad" role="alert">{error}</p>}
      {factoryAddress && !rows && !error && <p className="muted">Loading…</p>}
      {rows?.length === 0 && <p className="card muted">No drops yet.</p>}
      <ul className="drops">
        {rows?.map((d) => (
          <li key={d.id} className="card">
            <div className="card-head">
              <StatusBadge status={dropStatus(d)} />
              <span className="muted">#{d.id}</span>
            </div>
            <h3><Link href={`/drop/${d.id}`}>{d.name || `Drop #${d.id}`}</Link></h3>
            <p className="muted">
              {findTask(d.taskId)?.label ?? 'Unknown task'} · {formatEther(d.mintPrice)} BNB
            </p>
            <Supply minted={d.minted} max={d.maxSupply} />
            <CopyAddress label="Contract" address={d.drop} />
            <CopyAddress label="Creator" address={d.creator} />
          </li>
        ))}
      </ul>
    </>
  );
}
